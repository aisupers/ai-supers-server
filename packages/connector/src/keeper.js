import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import http from "node:http";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync, statSync, copyFileSync, statfsSync, createReadStream, lstatSync, openSync, fstatSync, readSync, writeSync, closeSync, readlinkSync, realpathSync, constants as FS } from "node:fs";
import { join, dirname } from "node:path";
import { execFile } from "node:child_process";
import { s3FromEnv } from "./s3.js";
export const KEEP_N = 7;
export const PROBE_MS = 30000;
export const PROBE_FAILS = 3;
export const RESTART_GAP_MS = 3 * 60000;
export const START_GRACE_MS = 90000;
export const SIG_SKEW_MS = 120000;
export const NAME_RE = /^aisupers-(\d{8})-(\d{6})\.tar\.gz$/;
const pad = (n) => String(n).padStart(2, "0");
export function backupName(d = new Date()) {
    return `aisupers-${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}.tar.gz`;
}
export function backupTime(name) {
    const m = NAME_RE.exec(String(name || ""));
    if (!m)
        return null;
    const t = Date.UTC(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6, 8), +m[2].slice(0, 2), +m[2].slice(2, 4), +m[2].slice(4, 6));
    return Number.isFinite(t) ? t : null;
}
export function pruneOld(names, keep = KEEP_N) {
    const ours = [...new Set(names)].filter((n) => NAME_RE.test(n)).sort().reverse();
    return ours.slice(Math.max(1, keep));
}
export function keepFromEnv(v) {
    const n = Math.floor(Number(v));
    return n >= 1 && n <= 60 ? n : KEEP_N;
}
export function backupAt(v) {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(v || "").trim());
    return m ? [Number(m[1]), Number(m[2])] : [3, 0];
}
const SECRET_FILE_RE = /(^|\/)(device\.key|\.boardkey|\.mcp\.json|auth\.json|\.credentials\.json)$/;
export function platformSkip(rel) {
    return /^(backups|caddy|\.pre-restore|\.restore-tmp)(\/|$)/.test(rel) || /-(wal|shm|journal)$/.test(rel);
}
const STAYS = /^(backups|caddy|\.pre-restore|\.restore-tmp)$/;
export function connectorSkip(rel) {
    if (SECRET_FILE_RE.test(rel))
        return true;
    if (/^(device\.key|home|npm|logs|ui\.json|\.cache)(\/|$)/.test(rel))
        return true;
    if (/^ai\/[^/]+\/\./.test(rel))
        return true;
    return false;
}
export function walk(root, skip, rel = "") {
    const out = [];
    let ents = [];
    try {
        ents = readdirSync(join(root, rel), { withFileTypes: true });
    }
    catch {
        return out;
    }
    for (const e of ents) {
        const r = rel ? `${rel}/${e.name}` : e.name;
        if (skip(r))
            continue;
        if (e.isDirectory()) {
            if (!skip(r + "/"))
                out.push(...walk(root, skip, r));
        }
        else if (e.isFile())
            out.push(r);
    }
    return out;
}
const isSqlite = (rel) => /\.(db|sqlite|sqlite3)$/.test(rel);
async function copySqlite(src, dst) {
    try {
        const S = process.getBuiltinModule("node:sqlite");
        const db = new S.DatabaseSync(src, { readOnly: true });
        try {
            await S.backup(db, dst);
        }
        finally {
            db.close();
        }
        return true;
    }
    catch {
        copyFileSync(src, dst);
        return false;
    }
}
const run = (cmd, args, opts = {}) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 64 * 1024 * 1024, ...opts }, (e, out, err) => (e ? rej(Object.assign(e, { stderr: String(err || "") })) : res(String(out)))));
export const CONNECTOR_MAX_BYTES = 1024 * 1024 * 1024;
export function copyNoFollow(src, dst, root = null, maxBytes = Infinity) {
    let fd;
    try {
        fd = openSync(src, FS.O_RDONLY | (FS.O_NOFOLLOW || 0));
    }
    catch {
        return -1;
    }
    try {
        const st = fstatSync(fd);
        if (!st.isFile() || st.size > maxBytes)
            return -1;
        if (root) {
            if (st.dev !== root.dev)
                return -1;
            let real = "";
            try {
                real = readlinkSync(`/proc/self/fd/${fd}`);
            }
            catch {
                try {
                    real = realpathSync(src);
                }
                catch {
                    return -1;
                }
            }
            if (!real.startsWith(root.real + "/"))
                return -1;
        }
        const out = openSync(dst, "w", 0o600), buf = Buffer.allocUnsafe(1 << 20);
        let n = 0, total = 0;
        try {
            while ((n = readSync(fd, buf, 0, buf.length, null)) > 0) {
                total += n;
                if (total > maxBytes) {
                    closeSync(out);
                    rmSync(dst, { force: true });
                    return -1;
                }
                writeSync(out, buf, 0, n);
            }
        }
        finally {
            try {
                closeSync(out);
            }
            catch { }
        }
        return total;
    }
    finally {
        closeSync(fd);
    }
}
export async function stageBackup({ platformDir, connectorDir, stage, connectorMax = CONNECTOR_MAX_BYTES }) {
    rmSync(stage, { recursive: true, force: true });
    const counts = { platform: 0, connector: 0, skipped: 0 };
    for (const [part, root, skip] of [["platform", platformDir, platformSkip], ["connector", connectorDir, connectorSkip]]) {
        mkdirSync(join(stage, part), { recursive: true });
        if (!root || !existsSync(root))
            continue;
        const rootId = { real: realpathSync(root), dev: statSync(root).dev };
        let left = part === "connector" ? connectorMax : Infinity;
        for (const rel of walk(root, skip)) {
            const dst = join(stage, part, rel);
            mkdirSync(dirname(dst), { recursive: true });
            if (part === "platform" && isSqlite(rel)) {
                await copySqlite(join(root, rel), dst);
                counts[part]++;
                continue;
            }
            const n = copyNoFollow(join(root, rel), dst, rootId, left);
            if (n < 0) {
                counts.skipped++;
                continue;
            }
            left -= n;
            counts[part]++;
        }
    }
    return counts;
}
export function tarListOk(names, types) {
    if (!names.length || names.length !== types.length)
        return false;
    return names.every((n, i) => {
        const t = types[i];
        if (t !== "-" && t !== "d")
            return false;
        const p = n.replace(/^\.\//, "");
        if (!p || p.startsWith("/") || p.split("/").includes(".."))
            return false;
        return /^(platform|connector)(\/|$)/.test(p);
    });
}
export const keeperKey = (ticketSecret) => createHmac("sha256", String(ticketSecret)).update("aisupers-keeper-v1").digest("hex");
const sha256hex = (b) => createHash("sha256").update(b ?? "").digest("hex");
export function keeperSign(key, ts, method, path, body = "") {
    return createHmac("sha256", key).update(`${ts}\n${String(method).toUpperCase()}\n${path}\n${sha256hex(body)}`).digest("hex");
}
export function keeperVerify(key, { ts, sig, method, path, body }, now = Date.now(), seen = null) {
    if (!key || !/^\d{10}$/.test(String(ts || "")) || !/^[0-9a-f]{64}$/.test(String(sig || "")))
        return false;
    if (Math.abs(now - Number(ts) * 1000) > SIG_SKEW_MS)
        return false;
    const want = Buffer.from(keeperSign(key, ts, method, path, body), "hex"), got = Buffer.from(String(sig), "hex");
    if (got.length !== want.length || !timingSafeEqual(got, want))
        return false;
    if (seen) {
        if (seen.has(sig))
            return false;
        seen.add(sig);
        if (seen.size > 2000)
            seen.delete(seen.values().next().value);
    }
    return true;
}
export function dockerApi({ socketPath = "/var/run/docker.sock", request = http.request } = {}) {
    const call = (method, path, timeoutMs = 60000) => new Promise((res, rej) => {
        const req = request({ socketPath, method, path, headers: { host: "docker" }, timeout: timeoutMs }, (r) => {
            let s = "";
            r.setEncoding("utf8");
            r.on("data", (d) => { s += d; });
            r.on("end", () => { let j = null; try {
                j = s ? JSON.parse(s) : null;
            }
            catch { } res({ status: r.statusCode, json: j }); });
        });
        req.on("timeout", () => req.destroy(new Error("docker timeout")));
        req.on("error", rej);
        req.end();
    });
    const okOr = async (p) => { const r = await p; if (r.status >= 300 && r.status !== 304)
        throw new Error(`docker ${r.status} ${r.json?.message || ""}`.trim()); return r.json; };
    return {
        inspect: (id) => okOr(call("GET", `/containers/${encodeURIComponent(id)}/json`)),
        list: (labelFilter) => okOr(call("GET", `/containers/json?all=1&filters=${encodeURIComponent(JSON.stringify({ label: [labelFilter] }))}`)),
        restart: (id) => okOr(call("POST", `/containers/${encodeURIComponent(id)}/restart?t=20`, 90000)),
        stop: (id) => okOr(call("POST", `/containers/${encodeURIComponent(id)}/stop?t=30`, 90000)),
        start: (id) => okOr(call("POST", `/containers/${encodeURIComponent(id)}/start`)),
    };
}
export async function findServices(docker, selfId) {
    const me = await docker.inspect(selfId);
    const project = me?.Config?.Labels?.["com.docker.compose.project"];
    if (!project)
        throw new Error("keeper isn't running under docker compose");
    const out = {};
    for (const c of (await docker.list(`com.docker.compose.project=${project}`)) || []) {
        const svc = c?.Labels?.["com.docker.compose.service"];
        if (svc === "platform" || svc === "connector" || svc === "keeper")
            out[svc] = c.Id;
    }
    return out;
}
export function containerView(j) {
    const st = j?.State || {};
    return { running: !!st.Running, health: st.Health?.Status || (st.Running ? "running" : String(st.Status || "unknown")), restarts: Number(j?.RestartCount) || 0, startedAt: st.StartedAt && !/^0001/.test(st.StartedAt) ? Date.parse(st.StartedAt) || null : null };
}
export function createKeeper({ env = process.env, platformDir = "/platform-data", connectorDir = "/connector-data", backupDir = "/backups", platformUrl = env.KEEPER_PLATFORM_URL || "http://platform.internal:8080", selfId = env.HOSTNAME || "", docker = dockerApi(), s3 = s3FromEnv(env), fetchImpl = globalThis.fetch, now = Date.now, clock = globalThis, log = (...a) => console.log(new Date().toISOString(), "[keeper]", ...a), version = "", } = {}) {
    const keep = keepFromEnv(env.BACKUP_KEEP);
    const [atH, atM] = backupAt(env.BACKUP_AT);
    const stateFile = join(backupDir, ".keeper.json");
    const S = (() => { try {
        return JSON.parse(readFileSync(stateFile, "utf8"));
    }
    catch {
        return {};
    } })();
    const save = () => { try {
        mkdirSync(backupDir, { recursive: true });
        writeFileSync(stateFile + ".tmp", JSON.stringify(S, null, 2));
        renameSync(stateFile + ".tmp", stateFile);
    }
    catch (e) {
        log("state:", e.message);
    } };
    const st = { fails: 0, busy: null, restoring: null, services: null, timers: [], seen: new Set(), notifyPending: S.notifyPending || null };
    function key() {
        try {
            const s = JSON.parse(readFileSync(join(platformDir, "secrets.json"), "utf8"));
            return /^[0-9a-f]{64}$/.test(String(s.BOARD_TICKET_SECRET || "")) ? keeperKey(s.BOARD_TICKET_SECRET) : "";
        }
        catch {
            return "";
        }
    }
    async function services() {
        if (!st.services || !st.services.platform)
            st.services = await findServices(docker, selfId);
        return st.services;
    }
    const localList = () => { try {
        return readdirSync(backupDir).filter((n) => NAME_RE.test(n));
    }
    catch {
        return [];
    } };
    async function backupNow(why = "manual") {
        if (st.busy || st.restoring)
            throw Object.assign(new Error(st.restoring ? "restoring" : "busy"), { code: st.restoring ? "restoring" : "busy" });
        const name = backupName(new Date(now()));
        st.busy = { name, startedAt: now(), why };
        const stage = join(backupDir, ".stage");
        try {
            mkdirSync(backupDir, { recursive: true });
            const counts = await stageBackup({ platformDir, connectorDir, stage });
            const part = join(backupDir, name + ".part");
            await run("tar", ["-czf", part, "-C", stage, "platform", "connector"]);
            renameSync(part, join(backupDir, name));
            for (const old of pruneOld(localList(), keep))
                rmSync(join(backupDir, old), { force: true });
            let cloud = "off";
            if (s3) {
                try {
                    await s3.put(name, join(backupDir, name));
                    const objs = await s3.list();
                    for (const old of pruneOld(objs.map((o) => o.name), keep))
                        await s3.del(old).catch(() => { });
                    cloud = "ok";
                }
                catch (e) {
                    cloud = "failed";
                    log(`cloud copy failed: ${e.message}`);
                }
            }
            S.last = { name, at: now(), ok: true, size: statSync(join(backupDir, name)).size, counts, cloud, why };
            log(`backup ${name} done (${counts.platform} + ${counts.connector} files, cloud: ${cloud})`);
            return S.last;
        }
        catch (e) {
            S.last = { name, at: now(), ok: false, error: String(e.stderr || e.message).slice(0, 300), why };
            log(`backup failed: ${S.last.error}`);
            throw e;
        }
        finally {
            rmSync(stage, { recursive: true, force: true });
            rmSync(join(backupDir, name + ".part"), { force: true });
            st.busy = null;
            save();
        }
    }
    async function list() {
        const local = localList().sort().reverse().map((n) => { let size = null; try {
            size = statSync(join(backupDir, n)).size;
        }
        catch { } return { id: n, where: "local", at: backupTime(n), size }; });
        let cloud = [], cloudError = null;
        if (s3) {
            try {
                cloud = (await s3.list()).filter((o) => NAME_RE.test(o.name)).sort((a, b) => (a.name < b.name ? 1 : -1)).map((o) => ({ id: o.name, where: "cloud", at: backupTime(o.name), size: o.size }));
            }
            catch (e) {
                cloudError = e.message;
            }
        }
        return { local, cloud, cloudOn: !!s3, cloudError, keep };
    }
    async function open(id, where) {
        if (!NAME_RE.test(String(id || "")))
            return null;
        if (where === "cloud")
            return s3 ? s3.getStream(id) : null;
        const f = join(backupDir, id);
        return existsSync(f) && lstatSync(f).isFile() ? { stream: createReadStream(f), size: statSync(f).size } : null;
    }
    async function restore(id, where) {
        if (!NAME_RE.test(String(id || "")))
            throw Object.assign(new Error("bad id"), { code: "bad_id" });
        if (st.busy || st.restoring)
            throw Object.assign(new Error("busy"), { code: st.restoring ? "restoring" : "busy" });
        let file = join(backupDir, id);
        if (where === "cloud") {
            if (!s3)
                throw Object.assign(new Error("no cloud"), { code: "not_found" });
        }
        else if (!existsSync(file))
            throw Object.assign(new Error("not found"), { code: "not_found" });
        const size = where === "cloud" ? null : statSync(file).size;
        const etaMin = Math.max(2, Math.ceil((size || 200e6) / 100e6) + 1);
        st.restoring = { id, where, startedAt: now(), etaMin, step: "starting" };
        (async () => {
            const tmp = join(platformDir, ".restore-tmp"), dl = join(backupDir, ".restore-download.tar.gz");
            const pre = join(platformDir, ".pre-restore");
            let stopped = false, moved = [];
            const svc = await services();
            try {
                if (where === "cloud") {
                    st.restoring.step = "download";
                    await s3.get(id, dl);
                    file = dl;
                }
                st.restoring.step = "check";
                const names = (await run("tar", ["-tzf", file])).split("\n").filter(Boolean);
                const types = (await run("tar", ["-tvzf", file])).split("\n").filter(Boolean).map((l) => l[0]);
                if (!tarListOk(names, types))
                    throw new Error("the backup has unexpected entries — not restoring it");
                rmSync(tmp, { recursive: true, force: true });
                mkdirSync(tmp, { recursive: true });
                await run("tar", ["-xzf", file, "-C", tmp, "--no-same-owner"]);
                if (!existsSync(join(tmp, "platform", "control.db")))
                    throw new Error("the backup has no platform database");
                st.restoring.step = "stop";
                await docker.stop(svc.platform);
                stopped = true;
                st.restoring.step = "swap";
                rmSync(pre, { recursive: true, force: true });
                mkdirSync(pre, { recursive: true });
                for (const n of readdirSync(platformDir)) {
                    if (STAYS.test(n))
                        continue;
                    renameSync(join(platformDir, n), join(pre, n));
                    moved.push(n);
                }
                for (const n of readdirSync(join(tmp, "platform")))
                    renameSync(join(tmp, "platform", n), join(platformDir, n));
                st.restoring.step = "start";
                await docker.start(svc.platform);
                stopped = false;
                S.lastRestore = { id, where, at: now(), ok: true };
                log(`restored ${id} (${where}); the data it replaced is in .pre-restore until the next restore`);
            }
            catch (e) {
                S.lastRestore = { id, where, at: now(), ok: false, error: String(e.stderr || e.message).slice(0, 300) };
                log(`restore failed: ${S.lastRestore.error}`);
                try {
                    for (const n of moved) {
                        rmSync(join(platformDir, n), { recursive: true, force: true });
                        renameSync(join(pre, n), join(platformDir, n));
                    }
                }
                catch (e2) {
                    log(`couldn't put the old data back: ${e2.message} — it is in ${pre}`);
                }
                if (stopped)
                    await docker.start(svc.platform).catch((e3) => log(`platform start: ${e3.message}`));
            }
            finally {
                rmSync(tmp, { recursive: true, force: true });
                rmSync(dl, { force: true });
                st.restoring = null;
                st.fails = 0;
                save();
            }
        })();
        return { startedAt: st.restoring.startedAt, etaMin };
    }
    async function status() {
        const out = { ok: true, version, keep, cloudOn: !!s3, backupAt: `${pad(atH)}:${pad(atM)}`, nextBackupAt: nextRun(), last: S.last || null, lastRestore: S.lastRestore || null,
            busy: st.busy, restoring: st.restoring, keeperRestarts: S.restarts || 0, lastRestartAt: S.lastRestartAt || null, services: {}, disk: null };
        try {
            const svc = await services();
            for (const k of ["platform", "connector", "keeper"])
                if (svc[k])
                    out.services[k] = containerView(await docker.inspect(svc[k]));
        }
        catch (e) {
            st.services = null;
            out.servicesError = e.message;
        }
        try {
            const f = statfsSync(backupDir);
            out.disk = { free: f.bavail * f.bsize, total: f.blocks * f.bsize };
        }
        catch { }
        return out;
    }
    function nextRun(from = now()) {
        const d = new Date(from);
        const t = new Date(d);
        t.setHours(atH, atM, 0, 0);
        if (t.getTime() <= from)
            t.setDate(t.getDate() + 1);
        return t.getTime();
    }
    async function healthy() {
        try {
            const r = await fetchImpl(`${platformUrl}/__health`, { signal: AbortSignal.timeout(5000) });
            return r.status < 500;
        }
        catch {
            return false;
        }
    }
    async function notify(body) {
        const k = key();
        if (!k)
            return false;
        const path = "/api/oss/keeper/notice", raw = JSON.stringify(body), ts = String(Math.floor(now() / 1000));
        try {
            const r = await fetchImpl(platformUrl + path, { method: "POST", headers: { "content-type": "application/json", "x-keeper-ts": ts, "x-keeper-sig": keeperSign(k, ts, "POST", path, raw) }, body: raw, signal: AbortSignal.timeout(10000) });
            return r.ok;
        }
        catch {
            return false;
        }
    }
    async function probe() {
        if (st.restoring)
            return;
        if (await healthy()) {
            st.fails = 0;
            if (st.notifyPending) {
                if (await notify(st.notifyPending)) {
                    st.notifyPending = null;
                    S.notifyPending = null;
                    save();
                }
                else if (++st.notifyPending.tries > 20) {
                    st.notifyPending = null;
                    S.notifyPending = null;
                    save();
                }
            }
            return;
        }
        st.fails++;
        if (st.fails < PROBE_FAILS)
            return;
        try {
            const svc = await services();
            const v = containerView(await docker.inspect(svc.platform));
            if (v.startedAt && now() - v.startedAt < START_GRACE_MS)
                return;
            if (S.lastRestartAt && now() - S.lastRestartAt < RESTART_GAP_MS)
                return;
            log(`platform didn't answer ${st.fails} times in a row — restarting it`);
            S.restarts = (S.restarts || 0) + 1;
            S.lastRestartAt = now();
            st.notifyPending = S.notifyPending = { event: "platform_restarted", fails: st.fails, at: now(), tries: 0 };
            save();
            st.fails = 0;
            await docker.restart(svc.platform);
        }
        catch (e) {
            st.services = null;
            log(`restart: ${e.message}`);
        }
    }
    function server() {
        return http.createServer(async (req, res) => {
            const send = (code, j) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(j)); };
            try {
                const chunks = [];
                let n = 0;
                for await (const c of req) {
                    n += c.length;
                    if (n > 64 * 1024)
                        return send(413, { error: "too_large" });
                    chunks.push(c);
                }
                const body = Buffer.concat(chunks).toString("utf8");
                const k = key();
                if (!keeperVerify(k, { ts: req.headers["x-keeper-ts"], sig: req.headers["x-keeper-sig"], method: req.method, path: req.url, body }, now(), st.seen))
                    return send(401, { error: "bad_signature" });
                const u = new URL(req.url, "http://keeper");
                const b = (() => { try {
                    return body ? JSON.parse(body) : {};
                }
                catch {
                    return {};
                } })();
                if (req.method === "GET" && u.pathname === "/status")
                    return send(200, await status());
                if (req.method === "GET" && u.pathname === "/backups")
                    return send(200, await list());
                if (req.method === "POST" && u.pathname === "/backup/now") {
                    if (st.busy || st.restoring)
                        return send(409, { error: st.restoring ? "restoring" : "busy" });
                    backupNow("manual").catch(() => { });
                    return send(202, { started: true });
                }
                if (req.method === "POST" && u.pathname === "/restore") {
                    try {
                        return send(202, await restore(b.id, b.where === "cloud" ? "cloud" : "local"));
                    }
                    catch (e) {
                        return send(e.code === "not_found" ? 404 : e.code === "bad_id" ? 400 : 409, { error: e.code || "failed" });
                    }
                }
                if (req.method === "GET" && u.pathname === "/backup/file") {
                    const id = u.searchParams.get("id"), o = await open(id, u.searchParams.get("where") === "cloud" ? "cloud" : "local");
                    if (!o)
                        return send(404, { error: "not_found" });
                    res.writeHead(200, { "content-type": "application/gzip", ...(o.size ? { "content-length": String(o.size) } : {}), "content-disposition": `attachment; filename="${id}"` });
                    o.stream.on("error", () => res.destroy());
                    o.stream.pipe(res);
                    return;
                }
                return send(404, { error: "not_found" });
            }
            catch (e) {
                log("http:", e.message);
                if (!res.headersSent)
                    send(500, { error: "failed" });
                else
                    res.destroy();
            }
        });
    }
    function start({ port = Number(env.KEEPER_PORT || 8090) } = {}) {
        const srv = server();
        srv.listen(port, "0.0.0.0", () => log(`listening on :${port} (compose network only) · backup every day ${pad(atH)}:${pad(atM)} · keep ${keep} · cloud ${s3 ? "on" : "off"}`));
        st.timers.push(clock.setInterval(() => { probe().catch((e) => log("probe:", e.message)); }, PROBE_MS));
        st.timers.push(clock.setInterval(() => {
            const d = new Date(now()), day = d.toDateString();
            if (d.getHours() === atH && d.getMinutes() === atM && S.lastDaily !== day) {
                S.lastDaily = day;
                save();
                backupNow("daily").catch(() => { });
            }
        }, 60000));
        return { srv, stop() { srv.close(); for (const t of st.timers)
                clock.clearInterval(t); } };
    }
    return { start, backupNow, list, open, restore, status, probe, nextRun, key, _st: st, _S: S };
}
