#!/usr/bin/env node
import { userInfo, homedir } from "node:os";
import { existsSync, realpathSync, readFileSync, statSync, renameSync, appendFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync, execFile } from "node:child_process";
import { isSea } from "node:sea";
import { fileURLToPath } from "node:url";
import { dataDir, ensureDirs, readConfig, writeConfig, readDeviceKey, writeDeviceKey, listWorkspaces, addWorkspace, migrateLegacy, wsDirOf, WS_ID_RE } from "../src/paths.js";
import { VERSION, pairStart, pairPoll, normBase, publicPairLink, makeApi } from "../src/api.js";
import { createConnector, defaultDeviceName } from "../src/connector.js";
import { createHost } from "../src/multi.js";
import { writeSelfShim, withSelfFirst } from "../src/selfBin.js";
import { connectorRunner } from "../src/runner/index.mjs";
import { redact } from "../src/redact.js";
import { collectDiag, packDiag } from "../src/diag.js";
import { layoutOf, viaCurrent } from "../src/update.js";
import { startLocalUi } from "../src/localUi.js";
import { windowStatusFrom, windowStatusFromFiles, windowStatusMulti, multiUiOptions, wantWindow, openBrowser } from "../src/window.js";
import { qrTerminal } from "../src/qr.js";
import { writeJoined, readJoined, joinedLine, forgetJoined, joinedFrom } from "../src/joined.js";
import { makeToolsRemote } from "../src/toolsRemote.js";
import { detectTools, installPlan, loadCompat, latestVersions, cmpVersion, installWithRollback, parseVersion, TOOLS } from "../src/tools.js";
import { runUninstall, belongsHere, CONNECTOR_FILES } from "../src/uninstall.js";
import { planAutostart, enableAutostart, disableAutostart, autostartStatus, autostartWire, stableNode, realUserHome } from "../src/autostart.js";
import { settingsView, applySetting, SETTINGS, isPrivateHost } from "../src/settings.js";
import { startWatchdog, crashGuard, STABLE_MS } from "../src/watchdog.js";
import { pinAllowed, fetchServerCert, installPin, childTrustFile } from "../src/tlsPin.js";
import { createKeeper } from "../src/keeper.js";
import { checkHostSafety } from "../src/hostSafety.js";
const SETTINGS_RESTART = new Set(Object.keys(SETTINGS).filter((k) => SETTINGS[k].needsRestart));
const HELP = `aisupers-connector ${VERSION} — puts the AIs on this computer into your AI workspace
  pair [--platform https://…] [--name <computer name>] [--ws <workspace no.>]   show the 8-digit code, wait for "allow" in the App
  pair --code dc_…                      your AI started the pairing (connector_pair_start): just wait for "allow"
  pair --insecure [--yes]               your own server on an IP / LAN name with a self-signed certificate: check its fingerprint, pin it
  run                                   the long-running connector (what the OS service starts)
  autostart status|enable|disable [--user]   start at boot (--user: no admin / root → starts at login, or linger on Linux)
  doctor                                check every AI on this computer (program / login / folder / key)
  status                                connected? which workspace? each AI ok? (exit 0 only when connected)
  unpair                                leave the workspace from this computer (shown after pairing: "Joined … Not yours? …")
  config [set <name> <value>]          settings: autoUpdate · sleepGuard · maxParallel · platformUrl (redactLogs is always on)
  ai                                    the AIs on this computer and how each one is
  logs [--tail N]                       the last N lines of the connector's log (default 50)
  diag [--upload] [--out DIR]           diagnostics bundle for support (log + self-check + system info, masked)
  open                                  the connector window: QR code to connect, then this computer's AIs and what they need
  sleep-guard status|enable|disable     keep the computer awake while the connector runs (on mains power only)
  tools [install <id|all>] [--dry-run]   Node / Git / Python / VS Code / Claude Code / Codex: what's here, install from official sources
  install-ai <claude-code|codex>        same as tools install <id>
  uninstall [--yes] [--delete-ai-folders]   stop + remove start-at-boot and the connector's files (AI folders kept unless asked)
  keeper                                one-machine install only (docker-compose.all.yml): daily backup + platform health restart
  --version`;
const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const has = (k) => argv.includes(k);
const underSudo = !!process.env.SUDO_USER && process.getuid?.() === 0;
const dir = underSudo ? dataDir(process.env, process.platform, realUserHome()) : ensureDirs(dataDir());
const windowSettings = {
    get: () => ({ settings: settingsView(readConfig(dir), { paired: isPaired() }) }),
    set: (k, v) => { const r = applySetting(readConfig(dir), k, v, { paired: isPaired() }); if (r.error)
        return { error: r.error }; writeConfig(dir, r.cfg); return { ok: true, needsRestart: SETTINGS_RESTART.has(k) }; },
};
const windowLogs = (n) => { const f = join(dir, "logs", "connector.log"); return existsSync(f) ? readFileSync(f, "utf8").trimEnd().split("\n").slice(-n) : []; };
const windowTools = () => detectTools();
const isPaired = () => !!readDeviceKey(dir) || listWorkspaces(dir).length > 0;
const firstWsDir = () => listWorkspaces(dir)[0]?.dir || dir;
async function windowDiag(c) {
    const doctor = c ? c.state.me?.ais?.map((ai) => { const h = c.state.health.get(Number(ai.ai_id)) || {}; return { ai: Number(ai.ai_id), name: ai.name || null, program: ai.program, health: h.health, msg: h.msg }; }) ?? null : null;
    const { name, bytes } = packDiag(collectDiag({ dir, doctor }));
    const out = join(dir, "diag");
    mkdirSync(out, { recursive: true, mode: 0o700 });
    writeFileSync(join(out, name), bytes, { mode: 0o600 });
    let uploaded = false;
    if (c) {
        try {
            await c.api.diag(bytes);
            uploaded = true;
        }
        catch { }
    }
    return { path: join(out, name), kb: Math.round(bytes.length / 1024), uploaded };
}
async function pinServerCert(cfg) {
    if (!pinAllowed(cfg.platformUrl))
        throw new Error(`--insecure is only for your own server on an IP address or LAN name (now: ${cfg.platformUrl}); a real domain should get a real certificate (Let's Encrypt is free)`);
    const host = new URL(cfg.platformUrl).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    const c = await fetchServerCert(cfg.platformUrl);
    console.log(`\n  ⚠ ${host} uses a certificate nobody vouches for (self-signed).\n  Its fingerprint (SHA-256):\n\n      ${c.fp}\n\n  Check it matches your server (on the server: openssl x509 -in <cert> -noout -fingerprint -sha256).\n  If it does, the connector will accept exactly this certificate for ${host} and nothing else.\n`);
    let ok = has("--yes");
    if (!ok && process.stdin.isTTY) {
        const rl = (await import("node:readline")).createInterface({ input: process.stdin, output: process.stdout });
        ok = (await new Promise((r) => rl.question('  Type "yes" if it matches: ', r))).trim().toLowerCase() === "yes";
        rl.close();
    }
    if (!ok)
        throw new Error("not pinned — run again and type yes (or add --yes once you've checked the fingerprint)");
    cfg.tlsPin = { host, pem: c.pem, fp: c.fp };
    writeConfig(dir, cfg);
    if (!(await installPin(cfg.tlsPin)))
        throw new Error("couldn't apply the pinned certificate on this Node version");
    console.log(`  pinned. (remove later: aisupers-connector config insecure off)\n`);
}
async function installFromWindow(id) {
    let body = null;
    const t = makeToolsRemote({ api: { tools: async (b) => { body = b; } }, base: readConfig(dir).platformUrl, dir });
    await t.install(null, [String(id || "")]);
    const r = body?.results?.[0];
    if (!r)
        throw new Error(body?.error === "busy" ? "another install is running — wait a moment" : "nothing to install");
    if (r.ok)
        return r.already ? `already installed${r.version ? " (v" + r.version + ")" : ""}` : `installed v${r.version}${r.needsLogin ? " — now sign in once: open it on this computer and follow the browser" : ""}`;
    throw new Error(r.rolledBack ? `${r.error} — put back v${r.rolledBack}` : r.error);
}
function selfPath() { return isSea() ? process.execPath : realpathSync(fileURLToPath(import.meta.url)); }
function selfExec() {
    const me = selfPath(), p = layoutOf(me).managed ? viaCurrent(me) : me;
    return isSea() ? [p] : [stableNode(process.execPath), p];
}
function isAdmin() {
    if (process.platform === "win32") {
        try {
            execFileSync("net", ["session"], { stdio: "ignore" });
            return true;
        }
        catch {
            return false;
        }
    }
    return process.getuid?.() === 0;
}
function autostartCtx({ admin }) {
    const sudoUser = process.env.SUDO_USER;
    const u = userInfo();
    const user = sudoUser || u.username;
    const home = sudoUser ? realUserHome(sudoUser) : homedir();
    return {
        platform: process.platform, user, uid: Number(process.env.SUDO_UID || u.uid), home, exec: selfExec(),
        dataDir: dir, admin, docker: existsSync("/.dockerenv"), alpine: existsSync("/etc/alpine-release"),
        winsw: opt("--winsw"),
    };
}
async function main() {
    if (!cmd || cmd === "-h" || cmd === "--help") {
        console.log(HELP);
        return;
    }
    if (cmd === "--version" || cmd === "-v") {
        console.log(VERSION);
        return;
    }
    {
        const c0 = readConfig(dir);
        if (c0.tlsPin?.pem && c0.tlsPin.host && (() => { try {
            return new URL(c0.platformUrl).hostname.replace(/^\[|\]$/g, "").toLowerCase() === c0.tlsPin.host;
        }
        catch {
            return false;
        } })()) {
            if (await installPin(c0.tlsPin))
                console.error(`⚠ ${c0.tlsPin.host}: self-signed certificate pinned (${String(c0.tlsPin.fp).slice(0, 23)}…) — only that exact certificate is accepted`);
            else
                console.error("⚠ couldn't apply the pinned certificate — connections to the self-signed server will fail");
            const ca = childTrustFile(dir, c0.tlsPin);
            if (ca)
                process.env.NODE_EXTRA_CA_CERTS = ca;
            else
                console.error("⚠ the pinned certificate is a CA certificate — the AI programs won't trust it (their MCP connection to the server will fail); use the server's own leaf certificate (open-source server: PUBLIC_IP)");
        }
    }
    if (underSudo && !["autostart", "status", "uninstall"].includes(cmd))
        throw new Error(`run "${cmd}" as yourself, not with sudo (sudo is only for: autostart enable|disable, uninstall)`);
    if (cmd === "pair" || cmd === "open") {
        const hs = checkHostSafety();
        if (hs.warning)
            console.error(hs.warning);
    }
    if (cmd === "pair") {
        const cfg = readConfig(dir);
        if (opt("--platform")) {
            const pu = normBase(opt("--platform"));
            if (/^http:/.test(pu) && !isPrivateHost(new URL(pu).hostname))
                throw new Error("http:// only works for a server on your own network (private address / LAN name); a public address needs https — self-signed? add --insecure to pin its certificate");
            if (cfg.platformUrl !== pu)
                delete cfg.tlsPin;
            cfg.platformUrl = pu;
            writeConfig(dir, cfg);
        }
        const movedId = migrateLegacy(dir);
        if (movedId)
            console.log(`(this computer's first workspace now lives in ws/${movedId}/)`);
        const already = listWorkspaces(dir);
        if (already.length)
            console.log(`This computer is already in ${already.length} workspace(s): ${already.map((w) => w.id).join(", ")} — pairing adds one more, they stay connected.\n这台电脑已经连着 ${already.length} 个工作台，再配一个不会断开它们。`);
        const savePaired = (r) => { const w = addWorkspace(dir, { platformUrl: readConfig(dir).platformUrl, deviceKey: r.device_key, tlsPin: readConfig(dir).tlsPin || null }); try {
            rmSync(join(w.dir, "state.json"), { force: true });
        }
        catch { } try {
            writeJoined(w.dir, r);
        }
        catch { } return w; };
        const given = opt("--code");
        if (given != null && !/^dc_[0-9a-f]{64}$/.test(given))
            throw new Error("--code must be the dc_… code from connector_pair_start");
        if (given) {
            console.log("\n  Waiting for the owner to tap \"Allow\" in the AISupers App (the 8-digit code is with your AI; valid 5 minutes)…\n");
            const r = await pairPoll({ base: cfg.platformUrl, deviceCode: given, interval: 5, expiresIn: 300 });
            savePaired(r);
            saidJoined(r);
            console.log("Next: aisupers-connector autostart enable   (then it runs by itself, even after a restart)");
            return;
        }
        if (has("--insecure"))
            await pinServerCert(cfg);
        const s = await pairStart({ base: cfg.platformUrl, name: opt("--name") || defaultDeviceName(), os: process.platform, arch: process.arch, ws: opt("--ws"), linked: already.length });
        s.verification_uri_complete = publicPairLink(s.verification_uri_complete, process.env.AISUPERS_PUBLIC_URL);
        if (s.verification_uri_complete && process.stdout.isTTY) {
            try {
                console.log("\n" + qrTerminal(s.verification_uri_complete).map((l) => "  " + l).join("\n"));
            }
            catch { }
        }
        console.log(`\n  Scan it with the AISupers App, or open App → Computers & connector → Add computer and enter:\n\n      ${String(s.user_code).replace(/(\d{4})(\d{4})/, "$1 $2")}\n\n  or open: ${s.verification_uri_complete}\n  (valid for ${Math.round((s.expires_in || 300) / 60)} minutes)\n`);
        const r = await pairPoll({ base: cfg.platformUrl, deviceCode: s.device_code, interval: s.interval, expiresIn: s.expires_in });
        savePaired(r);
        saidJoined(r);
        console.log("Next: aisupers-connector autostart enable   (then it runs by itself, even after a restart)");
        return;
    }
    if (cmd === "keeper") {
        if (!existsSync("/var/run/docker.sock"))
            throw new Error("keeper only runs as the keeper service of docker-compose.all.yml (needs /var/run/docker.sock)");
        createKeeper({ version: VERSION }).start();
        return;
    }
    if (cmd === "run") {
        const logFile = join(dir, "logs", "connector.log");
        const log = (...a) => {
            const line = `${new Date().toISOString()} ${redact(a.join(" "))}`;
            console.log(line);
            try {
                if (existsSync(logFile) && statSync(logFile).size > 5 * 1048576)
                    renameSync(logFile, logFile + ".1");
                appendFileSync(logFile, line + "\n", { mode: 0o600 });
            }
            catch { }
        };
        const stayUp = process.env.AISUPERS_STAY_UP === "1";
        const waitForNewKey = (old, why) => {
            log(`${why} — pair with: docker exec -it <container> aisupers-connector pair   (waiting, not restarting)`);
            setInterval(() => { const k = readDeviceKey(dir); if ((k && k !== old) || listWorkspaces(dir).length) {
                log("paired — restarting");
                process.exit(75);
            } }, 5000);
        };
        {
            let hs;
            try {
                hs = checkHostSafety();
            }
            catch (e) {
                if (e.code !== "unsafe_host")
                    throw e;
                for (const l of e.message.split("\n"))
                    log(l);
                if (stayUp) {
                    setInterval(() => { }, 3600000);
                    return;
                }
                process.exit(0);
            }
            if (hs.warning)
                log(hs.warning);
        }
        if (stayUp && !readDeviceKey(dir) && !listWorkspaces(dir).length)
            return waitForNewKey(null, "this container isn't paired yet");
        const LOUD = new Set(["error", "paused", "dropped", "api_error"]);
        const guard = crashGuard(dir), boot = guard.start();
        process.on("exit", (code) => guard.clean(code));
        setTimeout(() => guard.stable(), STABLE_MS).unref();
        if (process.env.AISUPERS_NO_WATCHDOG !== "1")
            startWatchdog({ dir });
        if (process.platform === "win32")
            try {
                for (const admin of [true, false])
                    for (const f of planAutostart(autostartCtx({ admin })).files || [])
                        if (/run-loop\.cmd$/i.test(f.path) && existsSync(f.path) && readFileSync(f.path, "utf8") !== f.content) {
                            writeFileSync(f.path, f.content);
                            log("run-loop.cmd updated to this version");
                        }
            }
            catch { }
        if (boot.safeMode)
            log(`SAFE MODE: the connector ended unexpectedly ${boot.crashes} times within an hour — staying connected but running no AI. Restart it from the App (or the window) when the cause is fixed; diagnose: aisupers-connector diag`);
        const selfBin = writeSelfShim(dir, selfExec());
        if (selfBin) {
            const e = withSelfFirst(process.env, selfBin);
            for (const k of Object.keys(e))
                if (k.toUpperCase() === "PATH")
                    process.env[k] = e[k];
        }
        const host = createHost({ root: dir, log,
            makeConnector: ({ id, dir: wsDir, machineWide, hosted, linked, log: wlog, updater, onStopped }) => {
                const runner = boot.safeMode ? null : connectorRunner({ maxParallel: settingsView(readConfig(wsDir)).find((x) => x.key === "maxParallel").value, onEvent: (e) => { if (LOUD.has(e.type))
                        wlog(e.message || `${e.type} AI ${e.aiId} #${e.msgId}`); } });
                return createConnector({ dir: wsDir, log: wlog, runner, self: selfPath(), selfBin, safeMode: boot.safeMode ? boot : null, beforeRestart: () => guard.stable(), machineWide, hosted, linked, ...(updater ? { updater } : {}), onStopped });
            },
            onAllStopped: (why) => {
                if (stayUp) {
                    log(`no workspace left (${why}) — pair with: docker exec -it <container> aisupers-connector pair   (waiting, not restarting)`);
                    setInterval(() => { }, 3600000);
                    return;
                }
                process.exitCode = 0;
                log("no workspace left on this computer — stopping (pair again: aisupers-connector pair)");
                setTimeout(() => process.exit(0), 300);
            } });
        const c = { get state() { return host.primary()?.state || { me: null, health: new Map() }; }, stop: () => host.stop(), retryNow: () => { for (const x of host.list())
                x.c?.retryNow(); }, doctorAll: async () => { for (const x of host.list())
                await x.c?.doctorAll().catch(() => { }); }, sendDiag: (req) => host.primary()?.sendDiag(req), api: { get base() { return host.primary()?.api.base; } } };
        let uiRef = null;
        for (const s of [process.stdout, process.stderr])
            s.on?.("error", () => { });
        for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]])
            process.on(sig, () => { guard.clean(code); log(`got ${sig}, stopping (pid ${process.pid}, parent ${process.ppid})`); uiRef?.close(); c.stop(); setTimeout(() => process.exit(code), 300); });
        process.on("exit", () => uiRef?.close());
        if (wantWindow() && readConfig(dir).localUi !== false) {
            startLocalUi({ dir, log, ...multiUiOptions(host), doctor: async () => { await c.doctorAll(); return windowStatusMulti(host).workspaces.flatMap((w) => w.ais); },
                pair: host.addPairing(), onPaired: (r) => host.onPaired(r), actions: { retry: () => c.retryNow(), tools: installFromWindow, diag: () => windowDiag(c),
                    restart: () => { log("restart asked from the window"); guard.stable(); uiRef?.close(); c.stop(); setTimeout(() => process.exit(75), 500); },
                    quit: () => { log("quit asked from the window"); uiRef?.close(); c.stop(); setTimeout(() => process.exit(0), 500); } },
                settings: windowSettings, logs: windowLogs, toolsStatus: windowTools })
                .then((ui) => { uiRef = ui; log(`window ready on 127.0.0.1:${ui.port} — open it with: aisupers-connector open`); }).catch((e) => log(`window: ${e.message}`));
        }
        const n = await host.start();
        if (!n) {
            if (stayUp) {
                setInterval(() => { }, 3600000);
                return log("this container isn't paired yet — pair with: docker exec -it <container> aisupers-connector pair   (waiting, not restarting)");
            }
            throw Object.assign(new Error("this computer isn't paired yet — run: aisupers-connector pair"), { code: "not_paired" });
        }
        if (n > 1)
            log(`connected to ${n} workspaces: ${host.list().map((x) => x.id).join(", ")}`);
        return;
    }
    if (cmd === "open") {
        let ui = null;
        try {
            ui = JSON.parse(readFileSync(join(dir, "ui.json"), "utf8"));
        }
        catch { }
        const alive = (pid) => { try {
            process.kill(pid, 0);
            return true;
        }
        catch {
            return false;
        } };
        const code = ui?.port && ui?.token && ui?.pid && alive(Number(ui.pid))
            ? await fetch(`http://127.0.0.1:${Number(ui.port)}/local/code`, { method: "POST", headers: { "x-ui-token": String(ui.token) }, signal: AbortSignal.timeout(2000) }).then((r) => (r.ok ? r.json() : null)).then((j) => (j && /^[0-9a-f]{32}$/.test(String(j.code)) ? String(j.code) : null)).catch(() => null)
            : null;
        if (code) {
            const go = `http://127.0.0.1:${Number(ui.port)}/?c=${code}`;
            console.log("opening the connector window …");
            if (!(await openBrowser(go)))
                console.log(`open this in a browser (works once, within a minute): ${go}`);
            return;
        }
        const cfg = readConfig(dir);
        const own = await startLocalUi({ dir, lang: /^zh/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? "zh" : "en",
            status: async () => windowStatusMulti({ list: () => listWorkspaces(dir).map((w) => ({ id: w.id, dir: w.dir, c: null })) }),
            doctor: async () => windowStatusMulti({ list: () => listWorkspaces(dir).map((w) => ({ id: w.id, dir: w.dir, c: null })) }).workspaces.flatMap((w) => w.ais),
            pair: { start: () => pairStart({ base: cfg.platformUrl, name: opt("--name") || defaultDeviceName(), os: process.platform, arch: process.arch, ws: opt("--ws"), linked: listWorkspaces(dir).length + (readDeviceKey(dir) ? 1 : 0) }),
                poll: (s) => pairPoll({ base: cfg.platformUrl, deviceCode: s.device_code, interval: s.interval, expiresIn: s.expires_in }) },
            settings: windowSettings, logs: windowLogs, toolsStatus: windowTools,
            onPaired: (r) => { migrateLegacy(dir); const w = addWorkspace(dir, { platformUrl: cfg.platformUrl, deviceKey: r.device_key, tlsPin: cfg.tlsPin || null }); try {
                rmSync(join(w.dir, "state.json"), { force: true });
            }
            catch { } try {
                writeJoined(w.dir, r);
            }
            catch { } },
            actions: { tools: installFromWindow, diag: () => windowDiag(null), autostart: () => new Promise((resolve, reject) => execFile(selfExec()[0], [...selfExec().slice(1), "autostart", "enable", "--user"], { encoding: "utf8" }, (e, out, err) => (e ? reject(new Error((err || e.message).trim())) : resolve(out.trim())))) },
        });
        const go = own.openUrl();
        console.log(`connector window: ${go}\n(the link works once, within a minute; keep this running while you use it; Ctrl+C to close)`);
        if (!(await openBrowser(go)))
            console.log("open the address above in a browser");
        for (const [sig, code] of [["SIGINT", 130], ["SIGTERM", 143]])
            process.on(sig, () => { own.close(); process.exit(code); });
        process.on("exit", () => own.close());
        return;
    }
    if (cmd === "autostart") {
        const sub = argv[1] || "status";
        const admin = !has("--user") && isAdmin();
        const plan = planAutostart(autostartCtx({ admin }));
        if (sub === "status") {
            for (const a of [true, false]) {
                const st = autostartStatus(planAutostart(autostartCtx({ admin: a })));
                if (st.enabled) {
                    console.log(`autostart: ${autostartWire(st)} (${st.kind}, ${st.level === "boot" ? "starts at boot, no login needed" : "starts after you log in"})`);
                    return;
                }
            }
            console.log("autostart: none — run: sudo aisupers-connector autostart enable");
            return;
        }
        if (sub === "enable") {
            if (!readDeviceKey(dir) && !listWorkspaces(dir).length)
                throw new Error("pair this computer first: aisupers-connector pair");
            if (plan.sudo && !admin)
                throw new Error("needs administrator: run with sudo, or add --user to start at login instead");
            enableAutostart(plan);
            const st = autostartStatus(plan);
            console.log(st.enabled ? `autostart on: ${plan.kind} (${st.level === "boot" ? "starts at boot, no login needed" : "starts after you log in"})` : `autostart set up as ${plan.kind}, but the system doesn't report it as enabled yet — check: aisupers-connector autostart status`);
            if (plan.note)
                console.log(plan.note);
            return;
        }
        if (sub === "disable") {
            disableAutostart(plan);
            console.log(`autostart off (${plan.kind})`);
            return;
        }
        throw new Error(`unknown: autostart ${sub}`);
    }
    if (cmd === "doctor") {
        migrateLegacy(dir);
        const all = listWorkspaces(dir);
        if (!all.length)
            throw Object.assign(new Error("this computer isn't paired yet — run: aisupers-connector pair"), { code: "not_paired" });
        for (const w of all) {
            const c = createConnector({ dir: w.dir, log: () => { }, hosted: true, machineWide: false, oneShot: true });
            if (all.length > 1)
                console.log(`[${w.id}]`);
            try {
                await c.loadMe();
                await c.doctorAll();
            }
            catch (e) {
                console.log(`  ✗ can't reach this workspace: ${e.message}`);
                continue;
            }
            for (const ai of c.state.me.ais) {
                const h = c.state.health.get(Number(ai.ai_id));
                console.log(`${all.length > 1 ? "  " : ""}${h.health === "ok" ? "✓" : "✗"} ${ai.name || ai.ai_id} (${ai.program}${h.program_ver ? " " + h.program_ver : ""})${h.msg ? " — " + h.msg : ""}`);
            }
            if (!c.state.me.ais.length)
                console.log(`${all.length > 1 ? "  " : ""}no AI is assigned to this computer yet`);
        }
        return;
    }
    if (cmd === "diag") {
        migrateLegacy(dir);
        const all = listWorkspaces(dir);
        const doctor = {};
        const conns = [];
        for (const w of all) {
            try {
                const c = createConnector({ dir: w.dir, log: () => { }, hosted: true, machineWide: false, oneShot: true });
                conns.push({ w, c });
                await c.loadMe();
                await c.doctorAll();
                doctor[w.id] = c.state.me.ais.map((ai) => { const h = c.state.health.get(Number(ai.ai_id)) || {}; return { ai: Number(ai.ai_id), name: ai.name || null, program: ai.program, health: h.health, msg: h.msg, program_ver: h.program_ver }; });
            }
            catch (e) {
                doctor[w.id] = { error: `self-check needs the platform: ${e.message}` };
            }
        }
        const { name, bytes } = packDiag(collectDiag({ dir, doctor: all.length ? doctor : null, extra: all.length ? { workspaces: all.map((w) => w.id) } : {} }));
        const out = join(opt("--out") || process.cwd(), name);
        writeFileSync(out, bytes, { mode: 0o600 });
        console.log(`diagnostics bundle: ${out} (${Math.round(bytes.length / 1024)} KB, keys / passwords / emails / phone numbers masked)`);
        if (has("--upload")) {
            const pick = opt("--ws") ? conns.find((x) => x.w.id === opt("--ws")) : conns[0];
            if (!pick)
                throw new Error(all.length ? `no workspace "${opt("--ws")}" here — ids: ${all.map((w) => w.id).join(", ")}` : "this computer isn't paired — send the file above to support instead");
            const one = packDiag(collectDiag({ dir: pick.w.dir, doctor: doctor[pick.w.id] || null }));
            const r = await pick.c.api.diag(one.bytes);
            console.log(`uploaded to ${pick.w.id}${r?.id ? ` (#${r.id})` : ""} — kept 7 days; only that workspace's owner and official support can download it`);
        }
        for (const x of conns)
            x.c.stop();
        return;
    }
    if (cmd === "unpair") {
        migrateLegacy(dir);
        const all = listWorkspaces(dir);
        if (!all.length) {
            console.log("This computer isn't paired (未配对).");
            return;
        }
        const want = opt("--ws");
        const w = want ? all.find((x) => x.id === want) : all.length === 1 ? all[0] : null;
        if (!w) {
            console.log(`${want ? `No workspace "${want}" here.` : "This computer is in several workspaces — say which one:"}\n${all.map((x) => `  aisupers-connector unpair --ws ${x.id}${readJoined(x.dir)?.ws_name ? `   (${readJoined(x.dir).ws_name})` : ""}`).join("\n")}\n这台电脑连着几个工作台，用 --ws 指定断开哪一个。`);
            process.exitCode = 1;
            return;
        }
        const j = readJoined(w.dir), key = readDeviceKey(w.dir);
        let told = false;
        try {
            await makeApi({ base: readConfig(w.dir).platformUrl, deviceKey: key }).unpair();
            told = true;
        }
        catch (e) {
            if (e?.status === 401)
                told = true;
            else
                console.error(`couldn't reach the platform (${e.message}) — the key is removed here anyway; also disconnect this computer in the App (我的电脑)`);
        }
        for (const f of ["device.key", "state.json", "held.json"]) {
            try {
                rmSync(join(w.dir, f), { force: true });
            }
            catch { }
        }
        forgetJoined(w.dir);
        const left = all.length - 1;
        console.log(`已断开${j?.ws_name ? `「${j.ws_name}」` : ""}，这台电脑不再替这个工作台干活${left ? `；另外 ${left} 个工作台照常` : ""}。\nDisconnected${j?.ws_name ? ` from "${j.ws_name}"` : ""}${told ? "" : " (on this computer only)"}${left ? `; the other ${left} workspace(s) keep running` : ". To stop it starting at boot: aisupers-connector autostart disable"}.`);
        return;
    }
    if (cmd === "status") {
        const all = listWorkspaces(dir);
        const ws = all.length ? all : readDeviceKey(dir) ? [{ id: null, dir }] : [];
        const alive = (pid) => { try {
            process.kill(pid, 0);
            return true;
        }
        catch {
            return false;
        } };
        if (!ws.length) {
            console.log(`not paired (未配对) — run: aisupers-connector pair\nversion ${VERSION} · data ${dir}`);
            process.exitCode = 1;
            return;
        }
        let allOk = true;
        console.log(`version ${VERSION} · data ${dir}${ws.length > 1 ? ` · ${ws.length} workspaces (连着 ${ws.length} 个工作台)` : ""}`);
        for (const w of ws) {
            const cfg = readConfig(w.dir);
            let st = null;
            try {
                st = JSON.parse(readFileSync(join(w.dir, "state.json"), "utf8"));
            }
            catch { }
            const up = st?.pid && alive(st.pid);
            const conn = st?.revoked ? "disconnected by the workspace owner (已被断开) — pair again: aisupers-connector pair"
                : !up || st.stopped ? "not running (没在运行) — start it: aisupers-connector autostart enable, or aisupers-connector run"
                    : st.safeMode ? `SAFE MODE (安全模式): connected but running no AI — it ended unexpectedly ${st.safeMode.crashes} times within an hour; restart it from the App or the window once the cause is fixed (连着但不跑 AI：一小时内意外退出 ${st.safeMode.crashes} 次)`
                        : st.connected ? `connected (已连上) to "${st.workspace}"`
                            : st.platform && !st.platform.ok ? `can't reach the platform (连不上平台), retrying — ${st.platform.error}`
                                : "connecting (正在连接)";
            if (!(up && st?.connected) || st?.safeMode)
                allOk = false;
            console.log(`${w.id ? `\n[${w.id}] ` : ""}${conn}\nplatform ${cfg.platformUrl}`);
            const j = readJoined(w.dir);
            if (j)
                console.log(joinedLine(j));
            if (up && st?.ais?.length)
                for (const a of st.ais)
                    console.log(`  ${a.health === "ok" ? "✓" : "✗"} ${a.name || a.ai} (${a.program})${a.msg ? " — " + a.msg : ""}`);
            if (up && st?.held)
                console.log(`  ${st.held} message(s) waiting for an AI that can't run right now`);
        }
        process.exitCode = allOk ? 0 : 1;
        return;
    }
    if (cmd === "uninstall") {
        const plans = [planAutostart(autostartCtx({ admin: true })), planAutostart(autostartCtx({ admin: false }))];
        const systemOn = (() => { try {
            return autostartStatus(plans[0]).enabled;
        }
        catch {
            return false;
        } })();
        if (systemOn && !underSudo && !isAdmin())
            throw new Error("this computer starts the connector at boot as a system service — run: sudo aisupers-connector uninstall");
        let deleteAi = has("--delete-ai-folders");
        if (!deleteAi && !has("--yes") && process.stdin.isTTY) {
            const { createInterface } = await import("node:readline/promises");
            const rl = createInterface({ input: process.stdin, output: process.stdout });
            deleteAi = /^y(es)?$/i.test((await rl.question("Also delete this computer's AI folders (handoff notes, memories, skills)? [y/N] ")).trim());
            rl.close();
        }
        const isDefaultDir = !process.env.AISUPERS_CONNECTOR_HOME;
        const launchers = process.platform === "win32" ? [join(process.env.LOCALAPPDATA || "", "AIsupers", "bin", "aisupers-connector.cmd")] : [join(underSudo ? realUserHome(process.env.SUDO_USER) : homedir(), ".local", "bin", "aisupers-connector"), "/usr/local/bin/aisupers-connector"];
        const r = runUninstall({ dir, plans, deleteAiFolders: deleteAi, disable: (p) => disableAutostart(p), status: (p) => autostartStatus(p), belongs: (p) => belongsHere(p, dir, { isDefaultDir }), launchers });
        await new Promise((res) => setTimeout(res, 3000));
        for (const f of CONNECTOR_FILES) {
            const p = join(dir, f);
            if (r.removedFiles.includes(f) && existsSync(p))
                rmSync(p, { recursive: true, force: true });
        }
        if (r.skippedAutostart.length)
            console.log(`left alone: ${r.skippedAutostart.join(", ")} — it starts a connector with a different data folder, not this one`);
        console.log(`start at boot removed: ${r.removedAutostart.length ? r.removedAutostart.join(", ") : "nothing was set up"}`);
        console.log(`removed: ${r.removedFiles.length ? r.removedFiles.join(", ") : "nothing"}${r.keptAi ? `\nkept: the AI folders in ${join(dir, "ai")} (delete them yourself, or run again with --delete-ai-folders)` : ""}`);
        console.log("keep-awake: nothing to restore (it only worked while the connector ran)");
        console.log("Last step: in the AISupers App → Settings → Computers & connector, remove this computer (only a person can).");
        if (r.skippedProgram)
            console.log(`left alone: ${r.skippedProgram} — it doesn't look like the connector's own program folder`);
        if (r.removedProgram.length)
            console.log(`the program itself: removed (${r.removedProgram.join(", ")})`);
        else
            console.log(process.platform === "win32" ? "The program itself: Windows Settings → Apps → AISupers Connector → Uninstall." : "The program itself: remove it the way you installed it (apt remove / rpm -e aisupers-connector, or delete the file).");
        return;
    }
    if (cmd === "tools" || cmd === "install-ai") {
        const server = has("--server") || (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY);
        const which = (b) => { try {
            execFileSync(process.platform === "win32" ? "where" : "which", [b], { stdio: "ignore" });
            return true;
        }
        catch {
            return false;
        } };
        const hasPm = { brew: which("brew"), winget: which("winget"), apt: which("apt-get"), dnf: which("dnf"), apk: which("apk"), npm: which("npm") };
        const { table: compat, from } = await loadCompat({ base: readConfig(dir).platformUrl, dir: underSudo ? null : dir });
        const install = cmd === "install-ai" ? [argv[1]] : argv[1] === "install" ? (argv[2] === "all" ? TOOLS.map((t) => t.id) : [argv[2]]) : null;
        if (!install) {
            const rows = await detectTools({ server, compat });
            const latest = hasPm.npm ? await latestVersions() : {};
            const mark = { ok: "✅", missing: "⬜", outdated: "⬆", untested: "⚠", not_needed: "·" };
            for (const r of rows) {
                const newer = r.version && latest[r.id] && cmpVersion(latest[r.id], r.version) > 0 ? ` · v${latest[r.id]} is out (we install tested versions: ${compat.tools?.[r.id]?.recommended || "—"})` : "";
                console.log(`${mark[r.status]} ${r.name.padEnd(12)} ${r.version ? "v" + r.version : r.status === "not_needed" ? "not needed on a server" : "not installed"}${r.loggedIn === true ? " · logged in" : r.loggedIn === false ? " · NOT logged in" : ""}${r.status === "untested" ? " · not a version we tested — `tools install " + r.id + "` switches to the tested one" : r.status === "outdated" ? " · older than we support — `tools install " + r.id + "` updates it" : ""}${newer}`);
            }
            console.log(`\nversion table: ${from === "platform" ? "latest from the platform (signed)" : from === "cache" ? "saved copy (signed)" : "built in"}`);
            console.log(`install: aisupers-connector tools install <${TOOLS.map((t) => t.id).join("|")}|all>`);
            return;
        }
        const rows = await detectTools({ server, compat });
        for (const id of install) {
            const row = rows.find((r) => r.id === id);
            if (!row)
                throw new Error(`unknown tool: ${id} (one of: ${TOOLS.map((t) => t.id).join(", ")})`);
            if (row.status === "not_needed" || (row.installed && row.status === "ok")) {
                console.log(`✓ ${row.name} already there${row.version ? " v" + row.version : ""}`);
                continue;
            }
            let plan;
            try {
                plan = installPlan(id, { has: hasPm, compat });
            }
            catch (e) {
                console.log(`✗ ${row.name}: ${e.message}`);
                continue;
            }
            for (const a of plan)
                console.log(`$ ${a.join(" ")}`);
            if (has("--dry-run"))
                continue;
            const tool = TOOLS.find((t) => t.id === id);
            const [cbin, cargs] = process.platform === "win32" && tool.checkWin ? tool.checkWin : tool.check;
            const r = await installWithRollback(id, {
                plan, previous: row.installed ? row.version : null,
                runArgv: async (a) => { execFileSync(a[0], a.slice(1), { stdio: "inherit", shell: process.platform === "win32" }); },
                check: async () => { try {
                    return parseVersion(execFileSync(cbin, cargs, { encoding: "utf8", shell: process.platform === "win32" }));
                }
                catch {
                    return null;
                } },
            });
            console.log(r.ok ? `✓ ${row.name} v${r.version}` : r.rolledBack ? `✗ ${row.name}: ${r.error} — put back v${r.rolledBack}` : `✗ ${row.name}: ${r.error}`);
            if (id === "node")
                hasPm.npm = which("npm");
        }
        if (install.some((id) => id === "claude-code" || id === "codex"))
            console.log("\nNext: log in with your own account — run `claude` (or `codex login`) on this computer and finish in the browser.");
        return;
    }
    if (cmd === "sleep-guard") {
        const sub = argv[1] || "status";
        const cfg = readConfig(dir);
        if (sub === "enable" || sub === "disable") {
            cfg.sleepGuard = sub === "enable";
            writeConfig(dir, cfg);
            console.log(`keep awake ${sub === "enable" ? "on (while on mains power; lid-closed sleep is not changed)" : "off"} — takes effect when the connector restarts`);
            return;
        }
        let st = null;
        try {
            st = JSON.parse(readFileSync(join(firstWsDir(), "state.json"), "utf8"));
        }
        catch { }
        const alive = st?.pid && !st.stopped && (() => { try {
            process.kill(st.pid, 0);
            return true;
        }
        catch {
            return false;
        } })();
        const now = cfg.sleepGuard === false ? "off (disabled)"
            : !alive ? "off — the connector isn't running (it keeps the computer awake only while it runs)"
                : { on: "on", off: "off", battery: "paused — on battery", unavailable: "not available on this computer" }[st.sleepGuard] || String(st.sleepGuard);
        console.log(`keep awake: ${now}`);
        return;
    }
    if (cmd === "config") {
        const cfg = readConfig(dir), paired = isPaired();
        if (argv[1] === "insecure") {
            if (argv[2] !== "off")
                throw new Error("to pin a self-signed certificate: aisupers-connector pair --insecure (it shows the fingerprint first); to stop: config insecure off");
            delete cfg.tlsPin;
            writeConfig(dir, cfg);
            console.log("pinned certificate removed — only normally trusted certificates are accepted now");
            return;
        }
        if (argv[1] === "set") {
            const r = applySetting(cfg, argv[2], argv[3], { paired });
            if (r.error)
                throw new Error({ unknown_setting: `no such setting: ${argv[2]} (see: aisupers-connector config)`, locked: `${argv[2]} can't be changed`, unpair_first: "this computer is paired with a server — to use another one, disconnect it in the App, then pair again", bad_value: `bad value for ${argv[2]}` }[r.error]);
            if (argv[2] === "platformUrl" && r.cfg.tlsPin)
                delete r.cfg.tlsPin;
            writeConfig(dir, r.cfg);
            if (argv[2] === "platformUrl" && /^http:/.test(r.cfg.platformUrl) && !/\/\/(127\.0\.0\.1|localhost)[:/]/.test(r.cfg.platformUrl + "/"))
                console.log("⚠ http:// is not encrypted: fine on your own LAN / for a quick test, risky across the internet (anyone on the way can read and change the traffic)");
            if (argv[2] === "platformUrl")
                console.log("⚠ only your own server: once paired, it can make the AIs here work, install tools and run commands on this computer");
            console.log(`${argv[2]} = ${settingsView(r.cfg, { paired }).find((x) => x.key === argv[2]).value ?? "auto"}${SETTINGS_RESTART.has(argv[2]) ? "  (takes effect after the connector restarts)" : ""}`);
            return;
        }
        for (const x of settingsView(cfg, { paired }))
            console.log(`${x.key.padEnd(12)} ${String(x.value ?? "auto").padEnd(28)}${x.locked ? " (locked)" : ""}`);
        if (cfg.tlsPin?.fp)
            console.log(`${"insecure".padEnd(12)} pinned self-signed certificate of ${cfg.tlsPin.host}: ${cfg.tlsPin.fp}   (remove: config insecure off)`);
        console.log("change: aisupers-connector config set <name> <on|off|auto|number|https://…>");
        return;
    }
    if (cmd === "ai") {
        const ws = listWorkspaces(dir).length ? listWorkspaces(dir) : [{ id: null, dir }];
        let any = false;
        for (const w of ws) {
            let st = null;
            try {
                st = JSON.parse(readFileSync(join(w.dir, "state.json"), "utf8"));
            }
            catch { }
            if (!st?.ais?.length)
                continue;
            any = true;
            if (w.id && ws.length > 1)
                console.log(`[${w.id}]`);
            for (const a of st.ais)
                console.log(`${w.id && ws.length > 1 ? "  " : ""}${a.health === "ok" ? "✓" : "✗"} ${a.name || a.ai} (${a.program})${a.msg ? " — " + a.msg : ""}`);
        }
        if (!any)
            console.log("no AI on this computer yet (assign one to this computer in the App)");
        return;
    }
    if (cmd === "logs") {
        const n = Math.max(1, Math.min(2000, Number(opt("--tail")) || 50));
        const f = join(dir, "logs", "connector.log");
        if (!existsSync(f)) {
            console.log("no log yet (the connector hasn't run on this computer)");
            return;
        }
        console.log(readFileSync(f, "utf8").trimEnd().split("\n").slice(-n).join("\n"));
        return;
    }
    throw new Error(`unknown command: ${cmd} (try --help)`);
}
main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(e.code === "not_paired" && cmd === "run" ? 0 : e.code === "not_paired" ? 2 : 1); });
function saidJoined(r) {
    console.log(joinedLine(joinedFrom(r)) || `Connected to workspace #${r?.ws_id ?? r?.ws ?? "?"}`);
}
