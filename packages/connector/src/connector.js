import { writeJoined, joinedFrom, joinedLine } from "./joined.js";
import { mkdirSync, writeFileSync, chmodSync, existsSync, readFileSync, rmSync, renameSync } from "node:fs";
import { hostname, userInfo, homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { makeApi, VERSION } from "./api.js";
import { Link, backoffDelay } from "./link.js";
import { watchWake } from "./wakeWatch.js";
import { startSleepGuard } from "./sleepGuard.js";
import { checkAi, resources } from "./doctor.js";
import { planAutostart, autostartStatus, autostartWire } from "./autostart.js";
import { makeToolsRemote } from "./toolsRemote.js";
import { makeRemoteExec } from "./remoteExec.js";
import { redact } from "./redact.js";
import { collectDiag, packDiag } from "./diag.js";
import { layoutOf } from "./update.js";
import { makeUpdater } from "./updater.js";
import { readDeviceKey, readConfig, aiFolder, ensureDirs, writeDeviceKey, DEVICE_KEY_RE } from "./paths.js";
import { settingsView } from "./settings.js";
import { checkIntegrity } from "./integrity.js";
import { packAiFolder, unpackAiFolder, openAiKey } from "./aiMove.js";
export const STATUS_EVERY_MS = 5 * 60000;
const NO_UPDATER = { start: () => null, stop() { }, info: () => null, now() { }, defer() { } };
export const convFields = (f) => (Math.floor(Number(f?.conv) || 0) > 0 ? { conv: Math.floor(Number(f.conv)), ...(f.temp === true ? { temp: true } : {}) } : {});
export const EXIT_STAY_STOPPED = 0;
export const EXIT_RESTART_ME = 75;
export const DOCTOR_RETRY_MS = 10 * 60000;
export function createConnector({ dir, runner = null, onStopped = null, safeMode = null, beforeRestart = null, sleepGuard: sleepGuardOpts = null, log: rawLog = (...a) => console.log(new Date().toISOString(), ...a), exec, clock = globalThis, WebSocketImpl, fetchImpl, autostartCtx, toolsRemote = null, updater = null, self = process.argv[1], selfBin = null, machineWide = true, hosted = false, linked = () => 0, oneShot = false } = {}) {
    const log = (...a) => rawLog(redact(a.join(" ")));
    ensureDirs(dir);
    const cfg = readConfig(dir);
    const deviceKey = readDeviceKey(dir);
    if (!deviceKey)
        throw Object.assign(new Error("this computer isn't paired yet — run: aisupers-connector pair"), { code: "not_paired" });
    const api = makeApi({ base: cfg.platformUrl, deviceKey, fetchImpl });
    const state = { me: null, health: new Map(), lastStatusSig: "", timers: [], stopped: false, link: null, unwatch: null, autostart: "none", held: loadHeld() };
    const folderOf = (ai) => aiFolder(dir, (state.me?.ais || []).find((x) => Number(x.ai_id) === Number(ai)) || { ai_id: ai });
    const ctx = () => ({ api, dir, me: state.me, aiFolder: folderOf, checkAi: checkOne });
    async function checkOne(aiId) {
        const ai = (state.me?.ais || []).find((x) => Number(x.ai_id) === Number(aiId));
        if (!ai)
            return false;
        let r;
        try {
            r = await checkAi({ program: ai.program, folder: aiFolder(dir, ai) }, exec ? { exec } : undefined);
        }
        catch {
            return false;
        }
        state.health.set(Number(ai.ai_id), r);
        return r.health === "ok";
    }
    state.tools = toolsRemote || makeToolsRemote({ api, base: cfg.platformUrl, dir, log });
    let keyNow = deviceKey;
    state.rexec = makeRemoteExec({ deviceKey: () => keyNow, send: (b) => api.rexec(b), log, clock, selfBin });
    state.updater = updater || (!machineWide ? NO_UPDATER : makeUpdater({ dir, cfg, layout: layoutOf(self || ""), version: VERSION, log, clock, fetchImpl,
        isIdle: () => !(Number(runner?.busy) > 0),
        onState: () => { if (!state.stopped)
            sendStatus(true).catch((e) => log(`status: ${e.message}`)); },
        okAis: () => (state.me?.ais || []).filter((ai) => state.health.get(Number(ai.ai_id))?.health === "ok").map((ai) => Number(ai.ai_id)),
        isHealthy: (ok) => !!state.link?.online && (Array.isArray(ok) ? ok : []).every((id) => !(state.me?.ais || []).some((ai) => Number(ai.ai_id) === Number(id)) || state.health.get(Number(id))?.health === "ok") }));
    runner?.onChange?.(() => { if (!state.stopped)
        sendStatus().catch((e) => log(`status: ${e.message}`)); });
    function loadHeld() {
        try {
            return JSON.parse(readFileSync(join(dir, "held.json"), "utf8")).filter((t) => t && t.ai != null && t.id != null);
        }
        catch {
            return [];
        }
    }
    function saveHeld() {
        try {
            writeFileSync(join(dir, "held.json"), JSON.stringify(state.held.slice(-500)) + "\n", { mode: 0o600 });
        }
        catch { }
    }
    function isBad(ai) {
        const h = state.health.get(Number(ai));
        return !!h && h.health !== "ok";
    }
    async function giveTask(t) {
        if (!mine(t.ai))
            await loadMe().catch(() => { });
        if (isBad(t.ai)) {
            if (!state.held.some((x) => Number(x.ai) === Number(t.ai) && Number(x.id) === Number(t.id))) {
                state.held.push(t);
                saveHeld();
                log(`AI ${t.ai} can't run right now (${state.health.get(Number(t.ai)).msg}) — message #${t.id} waits until it's fixed`);
            }
            api.ack(t.ai, t.id).catch(() => { });
            return;
        }
        runner?.onTask?.(t, ctx());
    }
    function releaseHeld() {
        if (!state.held.length)
            return;
        const ready = state.held.filter((t) => !isBad(t.ai));
        if (!ready.length)
            return;
        state.held = state.held.filter((t) => isBad(t.ai));
        saveHeld();
        log(`${ready.length} held message(s) can run now`);
        for (const t of ready)
            runner?.onTask?.(t, ctx());
    }
    async function loadMe() {
        const me = await api.me();
        for (const ai of me.ais || []) {
            const folder = aiFolder(dir, ai);
            if (!existsSync(folder))
                mkdirSync(folder, { recursive: true, mode: 0o700 });
            if (ai.member_key)
                writeSecret(join(folder, ".boardkey"), String(ai.member_key).trim() + "\n");
            try {
                writeAiMcp(folder, ai.program, api.base);
            }
            catch (e) {
                log(`AI ${ai.name || ai.ai_id}: couldn't write its MCP config: ${e.message}`);
            }
        }
        state.me = { ...me, ais: (me.ais || []).map(({ member_key, ...rest }) => rest) };
        log(`workspace ${me.ws_name ? `"${me.ws_name}"` : `#${me.ws_id}`} · ${state.me.ais.length} AI(s) on this computer`);
        try {
            state.joined = writeJoined(dir, me);
        }
        catch {
            state.joined = joinedFrom(me);
        }
        if (!state.joinedLogged) {
            state.joinedLogged = true;
            for (const l of joinedLine(state.joined).split("\n"))
                log(l);
        }
        runner?.onConfig?.(state.me, ctx());
    }
    async function doctorAll() {
        for (const ai of state.me?.ais || []) {
            try {
                writeAiMcp(aiFolder(dir, ai), ai.program, api.base);
            }
            catch { }
            let r;
            try {
                r = await checkAi({ program: ai.program, folder: aiFolder(dir, ai) }, exec ? { exec } : undefined);
            }
            catch (e) {
                r = { health: "bad", code: "folder_unwritable", msg: String(e.message).slice(0, 120), program_ver: null };
            }
            const prev = state.health.get(Number(ai.ai_id));
            if (!prev || prev.health !== r.health || prev.code !== r.code)
                log(`AI ${ai.name || ai.ai_id}: ${r.health}${r.msg ? " — " + r.msg : ""}`);
            state.health.set(Number(ai.ai_id), r);
            if (prev && prev.health !== "ok" && r.health === "ok") {
                try {
                    runner?.resumeAi?.(Number(ai.ai_id));
                }
                catch { }
            }
        }
        releaseHeld();
        writeState();
    }
    function readAutostart() {
        try {
            const actx = autostartCtx || { platform: process.platform, user: userInfo().username, uid: userInfo().uid, home: homedir(), exec: [process.execPath], dataDir: dir, admin: false, docker: existsSync("/.dockerenv") };
            const plans = [planAutostart({ ...actx, admin: true }), planAutostart({ ...actx, admin: false })];
            for (const p of plans) {
                const st = autostartStatus(p);
                if (st.enabled)
                    return autostartWire(st);
            }
        }
        catch { }
        return "none";
    }
    async function sendStatus(force = false) {
        let holds = {};
        try {
            holds = runner?.holds?.() || {};
        }
        catch { }
        const body = {
            ver: VERSION, os: process.platform, arch: process.arch, ...resources(),
            autostart: state.autostart,
            sleep_guard: state.sleepGuard?.state() || "off",
            update: state.updater.info(),
            safe_mode: safeMode ? { crashes: Number(safeMode.crashes) || 0 } : null,
            integrity: state.integrity?.ok === false ? { ok: false, bad: state.integrity.bad, files: [...state.integrity.missing, ...state.integrity.changed].slice(0, 10) } : { ok: state.integrity?.ok ?? null },
            settings: Object.fromEntries(settingsView(readConfig(dir)).filter((x) => x.key !== "platformUrl").map((x) => [x.key, x.value])),
            linked: Math.max(0, Math.min(50, Math.floor(Number(linked()) || 0))),
            ais: (state.me?.ais || []).map((ai) => {
                const h = state.health.get(Number(ai.ai_id)) || { health: "bad", msg: "还没自检", program_ver: null };
                const hold = holds[ai.ai_id] || holds[String(ai.ai_id)] || null;
                return { ai: Number(ai.ai_id), health: h.health, msg: h.msg == null ? h.msg : redact(h.msg), program_ver: h.program_ver, ...(hold ? { hold: hold.detail ? { ...hold, detail: redact(hold.detail) } : hold } : {}) };
            }),
        };
        const sig = JSON.stringify([body.autostart, body.ais, body.update]);
        if (!force && sig === state.lastStatusSig)
            return;
        const r = await api.status(body);
        state.lastStatusSig = sig;
        for (const p of r?.pending || [])
            giveTask({ ai: p.ai, id: p.id, ch: p.ch, kind: p.kind || "backlog", ...(p.skipped > 0 ? { skipped: p.skipped } : {}), ...convFields(p) });
        if (r?.pending?.length)
            log(`${r.pending.length} message(s) waited while this computer was away — handing them over`);
    }
    function writeState(extra = {}) {
        state.view = { ...(state.view || {}), ...extra };
        if (oneShot)
            return;
        const view = {
            at: Date.now(), pid: process.pid, ver: VERSION,
            safeMode: safeMode ? { crashes: Number(safeMode.crashes) || 0 } : null,
            workspace: state.me?.ws_name || (state.me?.ws_id != null ? `#${state.me.ws_id}` : null),
            owner: state.joined?.owner || null,
            connected: !!state.link?.online,
            platform: state.platform || null,
            autostart: state.autostart,
            sleep_guard: state.sleepGuard?.state() || "off",
            ais: (state.me?.ais || []).map((ai) => { const h = state.health.get(Number(ai.ai_id)) || {}; return { ai: Number(ai.ai_id), name: ai.name || null, program: ai.program, health: h.health || "unknown", msg: h.msg || null }; }),
            held: state.held.length,
            sleepGuard: state.sleepGuard?.state() || "off",
            ...state.view,
        };
        try {
            writeFileSync(join(dir, "state.json"), JSON.stringify(view, null, 2) + "\n", { mode: 0o600 });
        }
        catch { }
    }
    const safe = (name, fn) => async (...a) => { try {
        await fn(...a);
    }
    catch (e) {
        log(`${name}: ${e.message}`);
        if (e.revoked)
            onRevoked();
    } };
    function onRevoked() {
        if (state.stopped)
            return;
        log("this computer was disconnected from the workspace (device key revoked) — pair again: aisupers-connector pair");
        state.revoked = true;
        writeState({ revoked: true });
        stop();
        if (!hosted)
            process.exitCode = EXIT_STAY_STOPPED;
        onStopped?.("revoked");
    }
    async function onFrame(f) {
        if (f.t === "ai")
            return giveTask({ ai: f.ai, id: f.id, ch: f.ch, kind: f.kind, ...(f.skipped > 0 ? { skipped: f.skipped } : {}), ...convFields(f) });
        if (f.t === "cfg") {
            await loadMe();
            await doctorAll();
            return sendStatus();
        }
        if (f.t === "ctl" && f.op === "doctor") {
            await doctorAll();
            return sendStatus(true);
        }
        if (f.t === "ctl" && f.op === "rekey") {
            if (!DEVICE_KEY_RE.test(String(f.key || "")))
                return log("rekey ignored: the new key has the wrong shape");
            writeDeviceKey(dir, f.key);
            api.setKey(f.key);
            keyNow = f.key;
            log("device key replaced from the App — reconnecting with the new one");
            return state.link?.reconnect("rekey");
        }
        if (f.t === "rexec" || f.t === "rexec_stop")
            return state.rexec.onFrame(f);
        if (f.t === "ai_key")
            return onAiKey(f);
        if (f.t === "ai_move_out")
            return onMoveOut(f);
        if (f.t === "ai_move_in")
            return onMoveIn(f);
        if (f.t === "ping")
            return;
        if (f.t === "ctl" && f.op === "tools")
            return state.tools.check(f.req);
        if (f.t === "ctl" && f.op === "tools_install") {
            state.tools.install(f.req, f.tools).catch((e) => log(`tools install: ${e.message}`));
            return;
        }
        if (f.t === "ctl" && f.op === "diag")
            return sendDiag(f.req);
        if (f.t === "ctl" && f.op === "update_now")
            return state.updater.now();
        if (f.t === "ctl" && f.op === "update_defer")
            return state.updater.defer(f.hours);
        if (f.t === "ctl" && f.op === "restart_ai")
            return runner?.restartAi?.(f.ai, ctx());
        if (f.t === "ctl" && f.op === "restart_connector") {
            log("restart asked from the App");
            try {
                beforeRestart?.();
            }
            catch { }
            stop();
            clock.setTimeout(() => process.exit(EXIT_RESTART_ME), 200);
        }
    }
    const seenKeys = new Set();
    const mine = (ai) => (state.me?.ais || []).find((x) => Number(x.ai_id) === Number(ai));
    async function onAiKey(f) {
        const key = openAiKey(keyNow, f, seenKeys);
        if (!key) {
            log(`ignored a member key frame for AI ${Number(f.ai) || "?"}: not signed for this computer, expired or used`);
            return;
        }
        if (!mine(f.ai))
            await loadMe().catch(() => { });
        const ai = mine(f.ai);
        if (!ai || Number(f.device) !== Number(state.me?.device_id)) {
            log(`ignored a member key for AI ${f.ai}: it isn't assigned to this computer`);
            return;
        }
        const folder = aiFolder(dir, ai);
        mkdirSync(folder, { recursive: true, mode: 0o700 });
        writeSecret(join(folder, ".boardkey"), key + "\n");
        try {
            writeAiMcp(folder, ai.program, api.base);
        }
        catch (e) {
            log(`AI ${ai.name || ai.ai_id}: couldn't write its MCP config: ${e.message}`);
        }
        log(`AI ${ai.name || ai.ai_id}: got its new member key (moved here)`);
        try {
            await api.aiKeyAck(f.id);
        }
        catch (e) {
            log(`key ack: ${e.message}`);
        }
        try {
            await doctorAll();
            await sendStatus(true);
        }
        catch { }
    }
    async function onMoveOut(f) {
        const ai = Number(f.ai), move = Number(f.move);
        if (!(ai > 0) || !(move > 0))
            return;
        const folder = folderOf(ai);
        try {
            const { gz, count, skipped } = existsSync(folder) ? packAiFolder(folder) : packAiFolder(join(dir, ".empty-move"));
            await api.aiMoveUpload(move, gz);
            log(`AI ${ai} moved to another computer: sent ${count} file(s) (kept back: ${skipped.length ? skipped.slice(0, 8).join(", ") : "none"})`);
            if (existsSync(folder)) {
                try {
                    rmSync(join(folder, ".boardkey"), { force: true });
                }
                catch { }
                try {
                    renameSync(folder, `${folder}.moved-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}`);
                }
                catch { }
            }
        }
        catch (e) {
            log(`moving AI ${ai} out failed: ${e.message}`);
        }
    }
    async function onMoveIn(f) {
        const ai = Number(f.ai), move = Number(f.move);
        if (!(ai > 0) || !(move > 0))
            return;
        if (!mine(ai))
            await loadMe().catch(() => { });
        if (!mine(ai)) {
            log(`move bundle for AI ${ai} ignored: it isn't assigned to this computer`);
            return;
        }
        try {
            const folder = folderOf(ai);
            mkdirSync(folder, { recursive: true, mode: 0o700 });
            const n = unpackAiFolder(folder, await api.aiMoveGet(move));
            await api.aiMoveDone(move);
            log(`AI ${ai} moved here: ${n} file(s) from the old computer`);
            await doctorAll();
            await sendStatus(true);
        }
        catch (e) {
            log(`moving AI ${ai} in failed: ${e.message}`);
        }
    }
    async function sendDiag(req) {
        const doctor = (state.me?.ais || []).map((ai) => { const h = state.health.get(Number(ai.ai_id)) || {}; return { ai: Number(ai.ai_id), name: ai.name || null, program: ai.program, health: h.health || "unknown", msg: h.msg || null, program_ver: h.program_ver || null }; });
        const { name, bytes } = packDiag(collectDiag({ dir, doctor, extra: { live: { connected: !!state.link?.online, autostart: state.autostart, sleep_guard: state.sleepGuard?.state() || "off" } } }));
        const r = await api.diag(bytes, req);
        log(`diagnostics bundle sent (${name}, ${Math.round(bytes.length / 1024)} KB)${r?.id ? ` — #${r.id}` : ""}`);
        return r;
    }
    async function loadMeUntilReachable() {
        for (let attempt = 0; !state.stopped; attempt++) {
            try {
                await loadMe();
                state.platform = { ok: true };
                writeState();
                return true;
            }
            catch (e) {
                if (e.revoked) {
                    onRevoked();
                    return false;
                }
                const retryInMs = Math.max(e.retryAfterMs || 0, backoffDelay(attempt));
                state.platform = { ok: false, error: String(e.message).slice(0, 200), retryAt: Date.now() + retryInMs };
                writeState();
                log(`can't reach the platform yet (${e.message}) — trying again in ${Math.round(retryInMs / 1000)} s`);
                await new Promise((resolve) => { state.retryNow = resolve; state.retryTimer = clock.setTimeout(resolve, retryInMs); });
                clock.clearTimeout(state.retryTimer);
                state.retryNow = null;
            }
        }
        return false;
    }
    async function start() {
        if (state.updater.start() === "rollback")
            return api;
        state.autostart = readAutostart();
        state.sleepGuard = startSleepGuard({ enabled: machineWide && cfg.sleepGuard !== false, log, clock, ...(sleepGuardOpts || {}) });
        state.unwatch = watchWake((why) => { if (state.retryNow) {
            log(`${why} — trying the platform now`);
            state.retryNow();
        }
        else if (state.link) {
            log(`${why} — reconnecting`);
            state.link.wake(why);
        } }, { clock });
        if (!(await loadMeUntilReachable()))
            return api;
        await doctorAll();
        await safe("status", sendStatus)(true);
        state.link = new Link({ getUrl: api.streamUrl, WebSocketImpl, clock })
            .on("online", () => { log("connected"); writeState({ lastError: null }); safe("status", sendStatus)(true); })
            .on("offline", ({ code, reason, retryInMs }) => { log(`connection lost (${code}${reason ? " " + reason : ""}), retrying in ${Math.round(retryInMs / 1000)} s`); writeState({ lastError: `connection lost (${code})`, retryAt: Date.now() + retryInMs }); })
            .on("frame", safe("frame", onFrame))
            .on("revoked", onRevoked)
            .start();
        state.timers.push(clock.setInterval(safe("status", async () => { await sendStatus(true); writeState(); }), STATUS_EVERY_MS));
        state.timers.push(clock.setInterval(safe("doctor", async () => {
            if ([...state.health.values()].some((h) => h.health !== "ok")) {
                await doctorAll();
                await sendStatus();
            }
        }), DOCTOR_RETRY_MS));
        return api;
    }
    function stop() {
        if (state.stopped)
            return;
        state.stopped = true;
        writeState({ stopped: true });
        state.retryNow?.();
        state.sleepGuard?.stop();
        state.updater?.stop();
        state.rexec?.stopAll();
        state.link?.stop();
        state.unwatch?.();
        for (const t of state.timers)
            clock.clearInterval(t);
        try {
            runner?.stop?.();
        }
        catch { }
    }
    function retryNow() { state.retryNow?.(); }
    state.safeMode = safeMode;
    try {
        state.integrity = checkIntegrity(join(dirname(fileURLToPath(import.meta.url)), ".."));
    }
    catch {
        state.integrity = { ok: null, why: "single-file build" };
    }
    if (state.integrity.ok === false)
        log(`some of the connector's own files are missing or changed (${state.integrity.bad}) — often an antivirus quarantine; add the connector to its trusted list and reinstall: ${[...state.integrity.missing, ...state.integrity.changed].slice(0, 5).join(", ")}`);
    return { start, stop, api, state, onFrame, sendStatus, doctorAll, loadMe, giveTask, retryNow, sendDiag };
}
function writeSecret(f, text) {
    writeFileSync(f, text, { mode: 0o600 });
    try {
        chmodSync(f, 0o600);
    }
    catch { }
}
export function writeAiMcp(folder, program, base) {
    if (program !== "claude-code")
        return false;
    const kf = join(folder, ".boardkey");
    if (!existsSync(kf))
        return false;
    const key = readFileSync(kf, "utf8").trim();
    if (!key)
        return false;
    const read = (f) => { try {
        return JSON.parse(readFileSync(f, "utf8"));
    }
    catch {
        return {};
    } };
    const mf = join(folder, ".mcp.json");
    const m = read(mf);
    m.mcpServers = { ...(m.mcpServers || {}), board: { type: "http", url: `${base}/board/mcp`, headers: { Authorization: `Bearer ${key}` } } };
    writeSecret(mf, JSON.stringify(m, null, 2) + "\n");
    const sd = join(folder, ".claude");
    if (!existsSync(sd))
        mkdirSync(sd, { recursive: true, mode: 0o700 });
    const sf = join(sd, "settings.local.json");
    const st = read(sf);
    const servers = new Set([...(st.enabledMcpjsonServers || []), "board"]);
    const allow = new Set([...(st.permissions?.allow || []), "mcp__board"]);
    st.enabledMcpjsonServers = [...servers];
    st.permissions = { ...(st.permissions || {}), allow: [...allow] };
    writeSecret(sf, JSON.stringify(st, null, 2) + "\n");
    return true;
}
export function defaultDeviceName() {
    return hostname().replace(/\.local$/, "").slice(0, 60);
}
