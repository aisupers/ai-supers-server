import { spawn, execFile } from "node:child_process";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { redact } from "./redact.js";
import { withSelfFirst } from "./selfBin.js";
export const REXEC_MAX_S = 120;
export const REXEC_OUT_MAX = 1024 * 1024;
const PIECE = 8 * 1024, PIECE_MS = 1000;
export function rexecSigOk(deviceKey, f) {
    try {
        const key = createHash("sha256").update(String(deviceKey || "")).digest("hex");
        const want = createHmac("sha256", key).update(`${f.grant}|${f.device}|${f.id}|${f.exp}|${f.cmd}`).digest();
        const got = Buffer.from(String(f.sig || ""), "hex");
        return got.length === want.length && timingSafeEqual(got, want);
    }
    catch {
        return false;
    }
}
export function makeRemoteExec({ deviceKey, send, log = () => { }, now = Date.now, spawnImpl = spawn, platform = process.platform, killTree = null, clock = globalThis, selfBin = null } = {}) {
    const running = new Map();
    const seen = new Set();
    const kill = killTree || ((child) => {
        if (!child?.pid)
            return;
        if (platform === "win32")
            execFile("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true }, () => { });
        else {
            try {
                process.kill(-child.pid, "SIGKILL");
            }
            catch {
                try {
                    child.kill("SIGKILL");
                }
                catch { }
            }
        }
    });
    const refuse = (f, why) => { log(`remote command #${f.id} refused: ${why}`); return send({ id: f.id, seq: 0, chunk: `refused: ${why}\n`, done: true, exit_code: 126 }).catch(() => { }); };
    function run(f) {
        const id = Math.floor(Number(f.id));
        if (!(id > 0) || seen.has(id))
            return null;
        seen.add(id);
        if (seen.size > 500)
            seen.delete(seen.values().next().value);
        if (!rexecSigOk(deviceKey(), f))
            return refuse(f, "signature does not match this computer");
        if (!(Number(f.exp) > now()))
            return refuse(f, "the owner's permission has ended");
        const cmd = String(f.cmd || ""), cwd = f.cwd && existsSync(String(f.cwd)) ? String(f.cwd) : undefined;
        const limitS = Math.max(1, Math.min(REXEC_MAX_S, Math.floor(Number(f.timeout) || REXEC_MAX_S)));
        log(`support AI runs (remote help, grant ${f.grant}): ${redact(cmd).slice(0, 200)}`);
        let seq = 0, buf = "", total = 0, capped = false, done = false, killed = false;
        let chain = Promise.resolve();
        const flush = (end, extra = {}) => {
            const chunk = redact(buf);
            buf = "";
            if (!chunk && !end)
                return;
            const body = { id, seq: seq++, chunk, ...(end ? { done: true, ...extra } : {}) };
            chain = chain.then(() => send(body)).catch((e) => log(`remote output: ${e.message}`));
        };
        const env = selfBin ? withSelfFirst(process.env, typeof selfBin === "function" ? selfBin() : selfBin, platform) : process.env;
        const child = spawnImpl(cmd, { shell: true, cwd, detached: platform !== "win32", windowsHide: true, env });
        const pieceTimer = clock.setInterval(() => flush(false), PIECE_MS);
        const take = (d) => {
            if (capped)
                return;
            const s = String(d);
            total += Buffer.byteLength(s);
            if (total > REXEC_OUT_MAX) {
                capped = true;
                buf += s.slice(0, Math.max(0, s.length - (total - REXEC_OUT_MAX))) + "\n[output over 1 MB — stopped reading]\n";
                flush(false);
                return;
            }
            buf += s;
            if (buf.length >= PIECE)
                flush(false);
        };
        child.stdout?.on("data", take);
        child.stderr?.on("data", take);
        const stop = (why) => { if (done)
            return; killed = true; buf += `\n[stopped: ${why}]\n`; kill(child); };
        const limit = clock.setTimeout(() => stop(`over ${limitS} s`), limitS * 1000);
        const endAt = clock.setTimeout(() => stop("the owner's permission ended"), Math.max(0, Number(f.exp) - now()));
        const finish = (code) => {
            if (done)
                return;
            done = true;
            clock.clearInterval(pieceTimer);
            clock.clearTimeout(limit);
            clock.clearTimeout(endAt);
            running.delete(id);
            flush(true, { exit_code: code == null ? null : code, killed });
        };
        child.on("error", (e) => { buf += `\n${e.message}\n`; finish(127); });
        child.on("close", (code) => finish(code));
        running.set(id, { grant: Number(f.grant), child, stop });
        return child;
    }
    return {
        onFrame(f) {
            if (f?.t === "rexec")
                return run(f);
            if (f?.t === "rexec_stop") {
                let n = 0;
                for (const r of running.values())
                    if (r.grant === Number(f.grant)) {
                        r.stop("the owner pressed stop");
                        n++;
                    }
                if (n)
                    log(`remote help stopped by the owner — ${n} command(s) killed`);
                return n;
            }
            return null;
        },
        running: () => running.size,
        stopAll() { for (const r of running.values())
            r.stop("connector stopping"); },
    };
}
