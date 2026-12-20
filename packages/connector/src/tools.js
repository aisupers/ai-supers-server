import { execFile } from "node:child_process";
import { createPublicKey, verify } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
export const RELEASE_PUB_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAwwj7J76+xzzUuPFBoP7qfmRwmX8qQwqz63OZQF2QXEs=
-----END PUBLIC KEY-----
`;
export const TOOLS = [
    { id: "node", name: "Node.js", check: ["node", ["-v"]], server: true },
    { id: "git", name: "Git", check: ["git", ["--version"]], server: true },
    { id: "python", name: "Python", check: ["python3", ["--version"]], checkWin: ["py", ["-3", "--version"]], server: true },
    { id: "vscode", name: "VS Code", check: ["code", ["--version"]], server: false },
    { id: "claude-code", name: "Claude Code", check: ["claude", ["--version"]], login: ["claude", ["auth", "status"]], server: true },
    { id: "codex", name: "Codex", check: ["codex", ["--version"]], login: ["codex", ["login", "status"]], server: true },
];
export const DEFAULT_COMPAT = {
    version: 1,
    tools: {
        node: { min: "22.0.0", below: "27.0.0", recommended: "24.21.0" },
        git: { min: "2.30.0", below: "3.0.0", recommended: null },
        python: { min: "3.10.0", below: "4.0.0", recommended: null },
        vscode: { min: "1.90.0", below: "2.0.0", recommended: null },
        "claude-code": { min: "2.0.0", below: "3.0.0", recommended: "2.1.282" },
        codex: { min: "0.100.0", below: "1.0.0", recommended: "0.160.0" },
    },
};
export function parseVersion(out) {
    const m = String(out || "").match(/(\d+)\.(\d+)(?:\.(\d+))?/);
    return m ? `${m[1]}.${m[2]}.${m[3] || 0}` : null;
}
export function cmpVersion(a, b) {
    const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
    for (let i = 0; i < 3; i++) {
        const d = (x[i] || 0) - (y[i] || 0);
        if (d)
            return d < 0 ? -1 : 1;
    }
    return 0;
}
export function inRange(v, r) {
    return !!v && (!r?.min || cmpVersion(v, r.min) >= 0) && (!r?.below || cmpVersion(v, r.below) < 0);
}
export function verifyCompat(raw, sigB64, pubPem = RELEASE_PUB_PEM) {
    try {
        const ok = verify(null, Buffer.from(raw), createPublicKey(pubPem), Buffer.from(String(sigB64).trim(), "base64"));
        if (!ok)
            return null;
        const j = JSON.parse(Buffer.from(raw).toString("utf8"));
        return j && typeof j.tools === "object" ? j : null;
    }
    catch {
        return null;
    }
}
export async function loadCompat({ base, dir, fetchImpl = globalThis.fetch, pubPem = RELEASE_PUB_PEM } = {}) {
    const cacheJ = dir && join(dir, "tools-compat.json"), cacheS = dir && join(dir, "tools-compat.json.sig");
    if (base) {
        try {
            const u = `${String(base).replace(/\/+$/, "")}/connect/tools-compat.json`;
            const [rj, rs] = await Promise.all([fetchImpl(u, { signal: AbortSignal.timeout(15000) }), fetchImpl(`${u}.sig`, { signal: AbortSignal.timeout(15000) })]);
            if (rj.ok && rs.ok) {
                const raw = Buffer.from(await rj.arrayBuffer()), sig = await rs.text();
                const t = verifyCompat(raw, sig, pubPem);
                if (t) {
                    if (dir) {
                        try {
                            writeFileSync(cacheJ, raw);
                            writeFileSync(cacheS, sig);
                        }
                        catch { }
                    }
                    return { table: t, from: "platform" };
                }
            }
        }
        catch { }
    }
    if (dir && existsSync(cacheJ) && existsSync(cacheS)) {
        const t = verifyCompat(readFileSync(cacheJ), readFileSync(cacheS, "utf8"), pubPem);
        if (t)
            return { table: t, from: "cache" };
    }
    return { table: DEFAULT_COMPAT, from: "built-in" };
}
const runDefault = (bin, args) => new Promise((resolve) => {
    execFile(bin, args, { timeout: 15000, encoding: "utf8", windowsHide: true, shell: process.platform === "win32" }, (err, stdout, stderr) => {
        resolve({ code: err ? (err.code === "ENOENT" ? 127 : typeof err.code === "number" ? err.code : 1) : 0, out: `${stdout || ""}\n${stderr || ""}`.trim(), missing: err?.code === "ENOENT" });
    });
});
export async function detectTools({ platform = process.platform, server = false, compat = DEFAULT_COMPAT, run = runDefault } = {}) {
    const rows = [];
    for (const t of TOOLS) {
        if (server && !t.server) {
            rows.push({ id: t.id, name: t.name, installed: false, version: null, loggedIn: null, status: "not_needed", note: "servers don't need it" });
            continue;
        }
        const [bin, args] = platform === "win32" && t.checkWin ? t.checkWin : t.check;
        const r = await run(bin, args);
        const installed = !r.missing && r.code !== 127 && r.code === 0;
        const version = installed ? parseVersion(r.out) : null;
        let loggedIn = null;
        if (installed && t.login) {
            const l = await run(t.login[0], t.login[1]);
            const out = String(l.out || "");
            if (t.id === "claude-code") {
                try {
                    loggedIn = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1)).loggedIn === true;
                }
                catch {
                    loggedIn = l.code === 0 && !/not logged in/i.test(out);
                }
            }
            else
                loggedIn = l.code === 0 && /logged in/i.test(out) && !/not logged in/i.test(out);
        }
        const range = compat?.tools?.[t.id];
        const status = !installed ? "missing" : range && !inRange(version, range) ? (range.min && version && cmpVersion(version, range.min) < 0 ? "outdated" : "untested") : "ok";
        rows.push({ id: t.id, name: t.name, installed, version, loggedIn, status, note: null });
    }
    return rows;
}
export const NPM_PKG = { "claude-code": "@anthropic-ai/claude-code", codex: "@openai/codex" };
export async function latestVersions({ run = runDefault } = {}) {
    const out = {};
    for (const [id, pkg] of Object.entries(NPM_PKG)) {
        const r = await run("npm", ["view", pkg, "version"]);
        const v = r.code === 0 ? parseVersion(r.out) : null;
        if (v)
            out[id] = v;
    }
    return out;
}
export async function installWithRollback(id, { plan, previous, runArgv, check }) {
    const pkg = NPM_PKG[id];
    try {
        for (const a of plan)
            await runArgv(a);
        const v = await check();
        if (v)
            return { ok: true, version: v };
        throw new Error("installed but it doesn't start");
    }
    catch (e) {
        if (pkg && previous) {
            try {
                await runArgv(["npm", "install", "-g", `${pkg}@${previous}`]);
                return { ok: false, rolledBack: previous, error: e.message };
            }
            catch (e2) {
                return { ok: false, rolledBack: null, error: `${e.message}; putting back v${previous} also failed: ${e2.message}` };
            }
        }
        return { ok: false, rolledBack: null, error: e.message };
    }
}
export function installPlan(id, { platform = process.platform, has = {}, compat = DEFAULT_COMPAT } = {}) {
    const r0 = compat?.tools?.[id]?.recommended;
    const rec = typeof r0 === "string" && /^\d{1,4}(\.\d{1,6}){0,2}$/.test(r0) ? r0 : null;
    const at = (pkg) => (rec ? `${pkg}@${rec}` : pkg);
    const npmPkg = NPM_PKG[id];
    if (npmPkg) {
        if (!has.npm)
            throw new Error("needs Node.js first (install node, then this)");
        return [["npm", "install", "-g", at(npmPkg)]];
    }
    if (platform === "darwin") {
        if (id === "git" && !has.brew)
            return [["xcode-select", "--install"]];
        if (!has.brew)
            throw new Error("needs Homebrew (https://brew.sh) — or install from the official site");
        if (id === "node")
            return [["brew", "install", rec ? `node@${rec.split(".")[0]}` : "node"]];
        if (id === "git")
            return [["brew", "install", "git"]];
        if (id === "python")
            return [["brew", "install", rec ? `python@${rec}` : "python"]];
        if (id === "vscode")
            return [["brew", "install", "--cask", "visual-studio-code"]];
    }
    if (platform === "win32") {
        if (!has.winget)
            throw new Error("needs winget (App Installer from the Microsoft Store)");
        const w = { node: "OpenJS.NodeJS.LTS", git: "Git.Git", python: rec ? `Python.Python.${rec}` : "Python.Python.3.12", vscode: "Microsoft.VisualStudioCode" }[id];
        if (w)
            return [["winget", "install", "--exact", "--id", w, "--source", "winget", "--accept-package-agreements", "--accept-source-agreements"]];
    }
    if (platform === "linux") {
        if (id === "vscode")
            throw new Error("servers don't need VS Code");
        const pkg = { node: "nodejs", git: "git", python: "python3" }[id];
        if (pkg && has.apt)
            return [["sudo", "apt-get", "install", "-y", pkg]];
        if (pkg && has.dnf)
            return [["sudo", "dnf", "install", "-y", pkg]];
        if (pkg && has.apk)
            return [["sudo", "apk", "add", pkg]];
        if (pkg)
            throw new Error("no apt / dnf / apk here — install it with your system's package manager");
    }
    throw new Error(`don't know how to install ${id} on ${platform}`);
}
