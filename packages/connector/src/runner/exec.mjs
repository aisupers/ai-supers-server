import { spawn as nodeSpawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { win32 as winPath } from "node:path";
export function winResolve(cmd, args = [], { env = process.env, exists = existsSync, read = (f) => readFileSync(f, "utf8") } = {}) {
    if (!cmd || /[\\/:]/.test(cmd) || /\.[a-z0-9]+$/i.test(cmd))
        return null;
    const path = String(env.PATH ?? env.Path ?? "").split(";").filter(Boolean);
    const exts = String(env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").map((e) => e.toLowerCase()).filter((e) => /^\.[a-z0-9]+$/.test(e));
    const which = (name) => { for (const d of path)
        for (const e of exts) {
            const f = winPath.join(d, name + e);
            if (exists(f))
                return f;
        } return null; };
    const hit = which(cmd);
    if (!hit)
        return null;
    if (/\.(exe|com)$/i.test(hit))
        return { cmd: hit, args };
    if (/\.cmd$/i.test(hit)) {
        let txt = "";
        try {
            txt = read(hit);
        }
        catch { }
        const m = /"%~?dp0%?\\([^"%]+\.(?:c|m)?js)"/i.exec(txt);
        if (m) {
            const dir = winPath.dirname(hit), js = winPath.join(dir, m[1]);
            if (winPath.relative(dir, js).startsWith("..") || !exists(js))
                return { error: `${cmd} 的 npm 包装指向的文件找不到（${js}），重装一下这个程序` };
            const near = winPath.join(dir, "node.exe"), node = exists(near) ? near : which("node");
            if (!node || !/\.exe$/i.test(node))
                return { error: `${cmd} 是 npm 装的，要 Node.js 才能起，这台电脑上找不到 node.exe` };
            return { cmd: node, args: [js, ...args] };
        }
    }
    return { error: `${cmd} 只有 ${winPath.basename(hit)} 这种脚本包装，连接器不经过命令行起程序 —— 请装它的原生版（.exe）` };
}
export function killTree(child, { platform = process.platform, spawn = nodeSpawn } = {}) {
    if (!child || child.exitCode != null || child.killed && child.signalCode)
        return;
    try {
        if (platform === "win32")
            spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
        else
            process.kill(-child.pid, "SIGKILL");
    }
    catch {
        try {
            child.kill("SIGKILL");
        }
        catch { }
    }
}
export function runProcess({ cmd, args = [], cwd, env, input = "", stallMs = 15 * 60 * 1000, onLine, signal, spawn = nodeSpawn, kill = killTree, platform = process.platform, setTimer = setTimeout, clearTimer = clearTimeout, now = Date.now }) {
    return new Promise((resolve) => {
        const t0 = now();
        let child;
        if (platform === "win32" && spawn === nodeSpawn) {
            const w = winResolve(cmd, args, { env: env || process.env });
            if (w?.error) {
                resolve({ code: null, signal: null, stalled: false, stderrTail: w.error, spawnError: true, ms: 0 });
                return;
            }
            if (w) {
                cmd = w.cmd;
                args = w.args;
            }
        }
        try {
            child = spawn(cmd, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"], detached: platform !== "win32", windowsHide: true });
        }
        catch (e) {
            resolve({ code: null, signal: null, stalled: false, stderrTail: String(e?.message || e), spawnError: true, ms: 0 });
            return;
        }
        let stalled = false, finished = false, spawnErr = false, aborted = false, buf = "", errTail = "", timer = null;
        const arm = () => { if (timer)
            clearTimer(timer); timer = setTimer(() => { stalled = true; kill(child, { platform, spawn }); }, stallMs); };
        const flush = (s) => { buf += s; let i; while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i).replace(/\r$/, "");
            buf = buf.slice(i + 1);
            if (line && onLine) {
                try {
                    onLine(line);
                }
                catch { }
            }
        } };
        const done = (code, signal) => {
            if (finished)
                return;
            finished = true;
            if (timer)
                clearTimer(timer);
            if (buf.trim() && onLine) {
                try {
                    onLine(buf.trim());
                }
                catch { }
            }
            signalOpt?.removeEventListener?.("abort", onAbort);
            resolve({ code, signal, stalled, stderrTail: errTail.slice(-2000), ms: now() - t0, ...(spawnErr ? { spawnError: true } : {}), ...(aborted ? { aborted: true } : {}) });
        };
        const signalOpt = signal, onAbort = () => { aborted = true; kill(child, { platform, spawn }); };
        if (signalOpt?.aborted)
            onAbort();
        else
            signalOpt?.addEventListener?.("abort", onAbort, { once: true });
        arm();
        child.stdout?.setEncoding?.("utf8");
        child.stderr?.setEncoding?.("utf8");
        child.stdout?.on("data", (d) => { arm(); flush(String(d)); });
        child.stderr?.on("data", (d) => { arm(); errTail = (errTail + String(d)).slice(-4000); });
        child.on("error", (e) => { errTail += String(e?.message || e); if (!finished && ["ENOENT", "EACCES", "ENOTDIR", "EPERM"].includes(e?.code))
            spawnErr = true; done(null, null); });
        child.on("close", (code, signal) => done(code, signal));
        try {
            child.stdin?.on?.("error", () => { });
            child.stdin?.end(input);
        }
        catch { }
    });
}
