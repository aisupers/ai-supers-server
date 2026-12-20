import { createHash, createPublicKey, verify } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync, chmodSync, realpathSync } from "node:fs";
import { join, basename } from "node:path";
import { RELEASE_PUB_PEM } from "./tools.js";
export const TRIAL_MS = 2 * 60000;
export const MAX_TRIES = 3;
const SEMVER = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
export function newer(a, b) {
    const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
    for (let i = 0; i < 3; i++)
        if ((x[i] || 0) !== (y[i] || 0))
            return (x[i] || 0) > (y[i] || 0);
    return false;
}
export function layoutOf(selfPath, { exists = existsSync, lstat = lstatSync, readlink = readlinkSync, real = realpathSync } = {}) {
    const m = String(selfPath).match(/^(.*)[\\/]app[\\/](\d{1,4}\.\d{1,4}\.\d{1,4})(?:[\\/]|$)/);
    if (!m)
        return { managed: false, why: "not installed by the one-line installer (updates come from your package manager / installer)" };
    const home = m[1], appDir = join(home, "app"), cur = join(appDir, "current");
    try {
        if (!exists(cur) || !lstat(cur).isSymbolicLink())
            return { managed: false, why: "app/current is not a link" };
        if (basename(real(cur)) !== m[2])
            return { managed: false, why: "app/current points at another version" };
    }
    catch {
        return { managed: false, why: "app/current can't be read" };
    }
    return { managed: true, home, appDir, current: cur, version: m[2], sea: !/\.js$/.test(selfPath) };
}
export async function checkLatest({ base, current, platform = process.platform, arch = process.arch, fetchImpl = globalThis.fetch, pubPem = RELEASE_PUB_PEM }) {
    const u = `${String(base).replace(/\/+$/, "")}/latest.json`;
    const [rj, rs] = await Promise.all([fetchImpl(u, { signal: AbortSignal.timeout(20000) }), fetchImpl(`${u}.sig`, { signal: AbortSignal.timeout(20000) })]);
    if (!rj.ok || !rs.ok)
        throw new Error(`can't read ${u} (${rj.status} / ${rs.status})`);
    const raw = Buffer.from(await rj.arrayBuffer()), sig = (await rs.text()).trim();
    let ok = false;
    try {
        ok = verify(null, raw, createPublicKey(pubPem), Buffer.from(sig, "base64"));
    }
    catch { }
    if (!ok)
        throw new Error("latest.json signature doesn't match the release key — ignored");
    const j = JSON.parse(raw.toString("utf8"));
    if (!SEMVER.test(String(j.version)))
        throw new Error("latest.json has no proper version");
    if (!newer(j.version, current))
        return null;
    const f = j.files?.[`${platform}-${arch}`];
    if (!f || !/^[0-9a-f]{64}$/.test(String(f.sha256)) || !/^https:\/\//.test(String(f.url)))
        return null;
    return { version: String(j.version), file: String(f.file), url: f.url, url_cn: f.url_cn || null, sha256: f.sha256, size: Number(f.size) || null };
}
const run = (bin, args, timeout = 60000) => new Promise((resolve) => {
    execFile(bin, args, { timeout, encoding: "utf8", windowsHide: true }, (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === "number" ? err.code : 1) : 0, out: `${stdout || ""}${stderr || ""}`.trim() }));
});
export async function stageUpdate(info, { layout, fetchImpl = globalThis.fetch, exec = run, nodePath = process.execPath }) {
    const target = join(layout.appDir, info.version), tmp = join(layout.appDir, `.staging-${info.version}`);
    rmSync(tmp, { recursive: true, force: true });
    mkdirSync(tmp, { recursive: true });
    let bytes = null, lastErr = "";
    for (const url of [info.url, info.url_cn].filter(Boolean)) {
        try {
            const r = await fetchImpl(url, { signal: AbortSignal.timeout(10 * 60000) });
            if (!r.ok) {
                lastErr = `${url} → ${r.status}`;
                continue;
            }
            const b = Buffer.from(await r.arrayBuffer());
            if (createHash("sha256").update(b).digest("hex") !== info.sha256) {
                lastErr = `${url}: sha256 doesn't match the signed list`;
                continue;
            }
            bytes = b;
            break;
        }
        catch (e) {
            lastErr = `${url}: ${e.message}`;
        }
    }
    if (!bytes) {
        rmSync(tmp, { recursive: true, force: true });
        throw new Error(`download failed — ${lastErr}`);
    }
    let entry;
    if (/\.(tgz|tar\.gz)$/.test(info.file)) {
        const pkg = join(tmp, "pkg.tgz");
        writeFileSync(pkg, bytes);
        const t = await exec("tar", ["-xzf", pkg, "-C", tmp, "--strip-components=1"]);
        rmSync(pkg, { force: true });
        if (t.code !== 0) {
            rmSync(tmp, { recursive: true, force: true });
            throw new Error(`unpacking failed: ${t.out.slice(-200)}`);
        }
        entry = [nodePath, join(target, "bin", "aisupers-connector.js")];
    }
    else {
        writeFileSync(join(tmp, "aisupers-connector"), bytes);
        chmodSync(join(tmp, "aisupers-connector"), 0o755);
        entry = [join(target, "aisupers-connector")];
    }
    rmSync(target, { recursive: true, force: true });
    renameSync(tmp, target);
    const v = await exec(entry[0], [...entry.slice(1), "--version"], 30000);
    if (v.code !== 0 || v.out.trim() !== info.version) {
        rmSync(target, { recursive: true, force: true });
        throw new Error(`the new version doesn't start (${v.out.slice(-200) || "exit " + v.code})`);
    }
    return target;
}
export function switchCurrent(layout, version, { platform = process.platform, fs = { rmSync, symlinkSync, renameSync, unlinkSync } } = {}) {
    const tmp = join(layout.appDir, `.current-${process.pid}`);
    try {
        fs.unlinkSync(tmp);
    }
    catch {
        fs.rmSync(tmp, { force: true });
    }
    if (platform === "win32") {
        fs.symlinkSync(join(layout.appDir, version), tmp, "junction");
        try {
            fs.unlinkSync(layout.current);
        }
        catch (e) {
            if (e?.code !== "ENOENT")
                throw e;
        }
        fs.renameSync(tmp, layout.current);
        return;
    }
    fs.symlinkSync(version, tmp);
    fs.renameSync(tmp, layout.current);
}
export const readUpdate = (dir) => { try {
    return JSON.parse(readFileSync(join(dir, "update.json"), "utf8"));
}
catch {
    return {};
} };
export const writeUpdate = (dir, u) => { try {
    writeFileSync(join(dir, "update.json"), JSON.stringify(u, null, 2) + "\n", { mode: 0o600 });
}
catch { } };
export function startupUpdate({ dir, layout, version, now = Date.now() }) {
    const u = readUpdate(dir);
    if (u.state !== "trying" || !layout?.managed)
        return null;
    if (version !== u.to) {
        writeUpdate(dir, { ...u, state: "failed", reason: `restarted as v${version}, not v${u.to}`, at: now });
        return null;
    }
    const tries = (u.tries || 0) + 1;
    if (tries > MAX_TRIES) {
        rollback({ dir, layout, u, reason: `v${u.to} stopped ${MAX_TRIES} times before it could check itself`, now });
        return "rollback";
    }
    writeUpdate(dir, { ...u, tries });
    return "trial";
}
export function rollback({ dir, layout, u = readUpdate(dir), reason, now = Date.now() }) {
    if (u.from && existsSync(join(layout.appDir, u.from)))
        switchCurrent(layout, u.from);
    writeUpdate(dir, { ...u, state: "rolled_back", reason, at: now });
}
export function commitUpdate({ dir, layout, now = Date.now() }) {
    const u = readUpdate(dir);
    writeUpdate(dir, { ...u, state: "done", at: now, reason: null });
    for (const d of readdirSync(layout.appDir)) {
        if (SEMVER.test(d) && d !== u.to && d !== u.from)
            rmSync(join(layout.appDir, d), { recursive: true, force: true });
    }
}
export function viaCurrent(p) {
    return String(p).replace(/([\\/]app[\\/])\d{1,4}\.\d{1,4}\.\d{1,4}(?=[\\/]|$)/, "$1current");
}
