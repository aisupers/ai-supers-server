import { execFile } from "node:child_process";
import { redactDeep } from "./redact.js";
import { detectTools, installPlan, installWithRollback, loadCompat, latestVersions, parseVersion, cmpVersion, TOOLS } from "./tools.js";
export const INSTALL_STEP_MS = 20 * 60000;
const IDS = TOOLS.map((t) => t.id);
export function isServer(platform = process.platform, env = process.env) {
    return platform === "linux" && !env.DISPLAY && !env.WAYLAND_DISPLAY;
}
export function pickTools(tools) {
    if (tools === "all")
        return { ids: [...IDS], refused: [] };
    const list = Array.isArray(tools) ? tools.slice(0, 20).map((x) => String(x)) : [];
    return { ids: IDS.filter((id) => list.includes(id)), refused: list.filter((x) => !IDS.includes(x)).map((x) => x.slice(0, 40)) };
}
export function unattended(argv, { root = process.getuid?.() === 0 } = {}) {
    if (argv[0] !== "sudo")
        return argv;
    return root ? argv.slice(1) : ["sudo", "-n", ...argv.slice(1)];
}
const runAsync = (bin, args, timeout) => new Promise((resolve) => {
    execFile(bin, args, { timeout, encoding: "utf8", windowsHide: true, shell: process.platform === "win32", maxBuffer: 8 << 20 }, (err, stdout, stderr) => {
        resolve({ code: err ? (err.code === "ENOENT" ? 127 : typeof err.code === "number" ? err.code : 1) : 0, out: `${stdout || ""}\n${stderr || ""}`.trim(), missing: err?.code === "ENOENT", killed: !!err?.killed });
    });
});
export function makeToolsRemote({ api, base, dir, log = () => { }, platform = process.platform, server = isServer(platform), run = runAsync, compatLoader = loadCompat, latest = latestVersions } = {}) {
    let busy = false;
    const exec15 = (b, a) => run(b, a, 15000);
    const which = async (b) => (await run(platform === "win32" ? "where" : "which", [b], 10000)).code === 0;
    const hasPm = async () => ({ brew: await which("brew"), winget: await which("winget"), apt: await which("apt-get"), dnf: await which("dnf"), apk: await which("apk"), npm: await which("npm") });
    async function check(req, phase = "check", results = null) {
        const { table: compat, from } = await compatLoader({ base, dir });
        const rows = await detectTools({ platform, server, compat, run: exec15 });
        const pm = await hasPm();
        const newest = pm.npm ? await latest({ run: exec15 }).catch(() => ({})) : {};
        const tools = rows.map((r) => ({ ...r, recommended: compat.tools?.[r.id]?.recommended || null, newer: r.version && newest[r.id] && cmpVersion(newest[r.id], r.version) > 0 ? newest[r.id] : null }));
        const body = { req: req ?? null, phase, compat_from: from, compat_ver: compat.version ?? null, server, busy, tools, ...(results ? { results } : {}) };
        const out = redactDeep(body);
        await api.tools(out);
        return out;
    }
    async function install(req, wanted) {
        const { ids, refused } = pickTools(wanted);
        if (busy) {
            await api.tools({ req: req ?? null, phase: "install", busy: true, results: [], error: "busy" });
            return null;
        }
        busy = true;
        const results = refused.map((id) => ({ id, ok: false, error: "not a tool this connector installs" }));
        try {
            const { table: compat } = await compatLoader({ base, dir });
            const rows = await detectTools({ platform, server, compat, run: exec15 });
            const pm = await hasPm();
            for (const id of ids) {
                const row = rows.find((r) => r.id === id);
                if (row.status === "not_needed" || (row.installed && row.status === "ok")) {
                    results.push({ id, ok: true, already: true, version: row.version });
                    continue;
                }
                let plan;
                try {
                    plan = installPlan(id, { platform, has: pm, compat }).map((a) => unattended(a));
                }
                catch (e) {
                    results.push({ id, ok: false, error: e.message });
                    continue;
                }
                log(`installing ${row.name} (asked from the App): ${plan.map((a) => a.join(" ")).join(" && ")}`);
                const tool = TOOLS.find((t) => t.id === id);
                const [cbin, cargs] = platform === "win32" && tool.checkWin ? tool.checkWin : tool.check;
                const r = await installWithRollback(id, {
                    plan, previous: row.installed ? row.version : null,
                    runArgv: async (a) => {
                        const x = await run(a[0], a.slice(1), INSTALL_STEP_MS);
                        if (x.code !== 0)
                            throw new Error(x.killed ? `${a[0]} took longer than ${INSTALL_STEP_MS / 60000} min` : a[0] === "sudo" && /password/i.test(x.out) ? "needs an administrator password — run it on the computer: aisupers-connector tools install " + id : `${a.join(" ")} failed: ${x.out.slice(-300)}`);
                    },
                    check: async () => { const x = await exec15(cbin, cargs); return x.code === 0 ? parseVersion(x.out) : null; },
                });
                results.push({ id, ok: r.ok, version: r.version || null, rolledBack: r.rolledBack || null, error: r.error || null, needsLogin: r.ok && (id === "claude-code" || id === "codex") ? true : undefined });
                if (id === "node")
                    pm.npm = await which("npm");
            }
        }
        finally {
            busy = false;
        }
        log(`tools install done: ${results.map((x) => `${x.id} ${x.ok ? "ok" : "failed"}`).join(", ") || "nothing to do"}`);
        return check(req, "install", results);
    }
    return { check, install, busy: () => busy };
}
