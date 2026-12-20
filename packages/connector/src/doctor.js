import { execFile, execFileSync } from "node:child_process";
import { accessSync, constants, existsSync, mkdirSync, readFileSync } from "node:fs";
import { cpus, freemem, availableParallelism } from "node:os";
import { join } from "node:path";
export const PROGRAMS = {
    "claude-code": { bin: "claude", name: "Claude Code", version: ["--version"], auth: ["auth", "status"] },
    codex: { bin: "codex", name: "Codex", version: ["--version"], auth: ["login", "status"] },
    openclaw: { bin: "openclaw", name: "OpenClaw", version: ["--version"], auth: null },
};
export const HEALTH_TEXT = {
    ok: () => null,
    unknown_program: (p) => `不认识的 AI 程序：${p}`,
    no_program: (p) => `这台电脑上找不到 ${p} —— 在这台电脑上装好它（连接器窗口「装工具」里一键装）`,
    not_logged_in: (p) => `${p} 没登录或登录过期 —— 在这台电脑上重新登录`,
    folder_unwritable: () => "这个 AI 的文件夹写不进去 —— 检查磁盘空间和文件夹权限",
    key_missing: () => "这个 AI 的成员钥匙还没下发 —— 等平台下发或在 App 里重新挂到这台电脑",
};
const run = (bin, args, { timeoutMs = 15000, cwd } = {}) => new Promise((resolve) => {
    execFile(bin, args, { timeout: timeoutMs, cwd, encoding: "utf8", windowsHide: true, shell: process.platform === "win32" }, (err, stdout, stderr) => {
        resolve({ code: err ? (typeof err.code === "number" ? err.code : err.code === "ENOENT" ? 127 : 1) : 0, out: `${stdout || ""}\n${stderr || ""}`.trim(), missing: err?.code === "ENOENT" });
    });
});
export function parseLoggedIn(program, code, out) {
    const t = String(out || "");
    if (program === "claude-code") {
        try {
            const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
            if (typeof j.loggedIn === "boolean")
                return j.loggedIn;
        }
        catch { }
        if (/not logged in|logged out|no credentials|please run.*login/i.test(t))
            return false;
        return code === 0;
    }
    if (program === "codex") {
        if (/not logged in/i.test(t))
            return false;
        return code === 0 && /logged in/i.test(t);
    }
    return code === 0;
}
export function parseVersion(out) {
    const m = String(out || "").match(/\d+\.\d+\.\d+(?:[-+.][0-9A-Za-z.]+)?/);
    return m ? m[0] : null;
}
function bad(code, p) { return { health: "bad", code, msg: HEALTH_TEXT[code](p) }; }
export async function checkAi({ program, folder }, { exec = run, fs = { existsSync, mkdirSync, accessSync, readFileSync } } = {}) {
    const P = PROGRAMS[program];
    if (!P)
        return { ...bad("unknown_program", String(program).slice(0, 40)), program_ver: null };
    const v = await exec(P.bin, P.version);
    if (v.missing || v.code === 127)
        return { ...bad("no_program", P.name), program_ver: null };
    const program_ver = parseVersion(v.out);
    if (P.auth) {
        const a = await exec(P.bin, P.auth, { cwd: fs.existsSync(folder) ? folder : undefined });
        if (!parseLoggedIn(program, a.code, a.out))
            return { ...bad("not_logged_in", P.name), program_ver };
    }
    try {
        if (!fs.existsSync(folder))
            fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
        fs.accessSync(folder, constants.W_OK);
    }
    catch {
        return { ...bad("folder_unwritable", P.name), program_ver };
    }
    const keyFile = join(folder, ".boardkey");
    if (!fs.existsSync(keyFile) || !String(fs.readFileSync(keyFile, "utf8")).trim())
        return { ...bad("key_missing", P.name), program_ver };
    return { health: "ok", code: "ok", msg: null, program_ver };
}
export function suggestParallel(cpu, memFreeMb) {
    return Math.max(1, Math.min(Math.floor(cpu), Math.floor(memFreeMb / 800)));
}
export function parseVmStat(out) {
    const page = Number((String(out).match(/page size of (\d+) bytes/) || [])[1]) || 4096;
    const n = (k) => Number((String(out).match(new RegExp(`Pages ${k}:\\s+(\\d+)`)) || [])[1]) || 0;
    return (n("free") + n("inactive") + n("speculative") + n("purgeable")) * page;
}
export function parseMemAvailable(meminfo) {
    const kb = Number((String(meminfo).match(/^MemAvailable:\s+(\d+)\s+kB/m) || [])[1]);
    return kb ? kb * 1024 : 0;
}
export function availableMem({ platform = process.platform, run = (c, a) => execFileSync(c, a, { encoding: "utf8", timeout: 5000 }), read = (f) => readFileSync(f, "utf8") } = {}) {
    try {
        if (platform === "darwin") {
            const b = parseVmStat(run("vm_stat", []));
            if (b)
                return b;
        }
        if (platform === "linux") {
            const b = parseMemAvailable(read("/proc/meminfo"));
            if (b)
                return b;
        }
    }
    catch { }
    return freemem();
}
export function resources({ cpuCount = (availableParallelism?.() || cpus().length), free = availableMem() } = {}) {
    const mem_free_mb = Math.floor(free / 1048576);
    return { cpu: cpuCount, mem_free_mb, suggest_parallel: suggestParallel(cpuCount, mem_free_mb) };
}
