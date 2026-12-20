import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync, readdirSync, renameSync, symlinkSync, lstatSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, basename, dirname } from "node:path";
export function dataDir(env = process.env, platform = process.platform, home = homedir()) {
    if (env.AISUPERS_CONNECTOR_HOME)
        return env.AISUPERS_CONNECTOR_HOME;
    if (platform === "darwin")
        return join(home, "Library", "Application Support", "AIsupers", "connector");
    if (platform === "win32")
        return join(env.LOCALAPPDATA || join(home, "AppData", "Local"), "AIsupers", "connector");
    return join(env.XDG_DATA_HOME || join(home, ".local", "share"), "aisupers", "connector");
}
export function ensureDirs(dir) {
    for (const d of [dir, join(dir, "ai"), join(dir, "logs")])
        if (!existsSync(d))
            mkdirSync(d, { recursive: true, mode: 0o700 });
    return dir;
}
export const DEVICE_KEY_RE = /^dev_(?:\d{1,9}_)?[0-9a-f]{64}$/;
export function readDeviceKey(dir) {
    const f = join(dir, "device.key");
    if (!existsSync(f))
        return null;
    const k = readFileSync(f, "utf8").trim();
    return DEVICE_KEY_RE.test(k) ? k : null;
}
export function writeDeviceKey(dir, key) {
    if (!DEVICE_KEY_RE.test(key))
        throw new Error("device key has the wrong shape");
    const f = join(dir, "device.key");
    writeFileSync(f, key + "\n", { mode: 0o600 });
    try {
        chmodSync(f, 0o600);
    }
    catch { }
}
const DEFAULTS = {
    platformUrl: "https://ai.aisupers.app",
    autostart: true,
};
const readJson = (f) => { if (!existsSync(f))
    return {}; try {
    return JSON.parse(readFileSync(f, "utf8")) || {};
}
catch {
    return {};
} };
export function readConfig(dir) {
    const c = readJson(join(dir, "config.json"));
    if (isWsDir(dir)) {
        const { platformUrl, tlsPin, ...top } = readJson(join(dir, "..", "..", "config.json"));
        return { ...DEFAULTS, ...top, ...c };
    }
    return { ...DEFAULTS, ...c };
}
export function writeConfig(dir, cfg) {
    writeFileSync(join(dir, "config.json"), JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
}
export function aiFolder(dir, ai) {
    const name = String(ai.folder ?? ai.ai_id ?? "");
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(name))
        throw new Error(`bad AI folder name: ${name.slice(0, 40)}`);
    return join(dir, "ai", name);
}
export const WS_DIR = "ws";
export const WS_ID_RE = /^[a-z0-9][a-z0-9.-]{0,120}-\d{1,9}$/;
export const isWsDir = (dir) => basename(dirname(dir)) === WS_DIR && WS_ID_RE.test(basename(dir));
export function wsIdOf(platformUrl, deviceKey) {
    let host = "local";
    try {
        host = new URL(String(platformUrl)).host.toLowerCase().replace(/[^a-z0-9.-]/g, "-").replace(/^[^a-z0-9]+/, "") || "local";
    }
    catch { }
    const m = /^dev_(\d{1,9})_/.exec(String(deviceKey || ""));
    return `${host.slice(0, 120)}-${m ? Number(m[1]) : 0}`;
}
export const wsDirOf = (root, id) => { if (!WS_ID_RE.test(String(id)))
    throw new Error(`bad workspace id: ${String(id).slice(0, 40)}`); return join(root, WS_DIR, id); };
export function listWorkspaces(root, skipped = null) {
    const base = join(root, WS_DIR);
    if (!existsSync(base))
        return [];
    const out = [];
    for (const id of readdirSync(base)) {
        if (!WS_ID_RE.test(id))
            continue;
        const dir = join(base, id);
        if (!readDeviceKey(dir))
            continue;
        const own = readJson(join(dir, "config.json"));
        if (!own.platformUrl) {
            skipped?.push(id);
            continue;
        }
        out.push({ id, dir, added: Number(own.addedAt) || 0 });
    }
    return out.sort((a, b) => a.added - b.added || (a.id < b.id ? -1 : 1)).map(({ id, dir }) => ({ id, dir }));
}
export function addWorkspace(root, { platformUrl, deviceKey, tlsPin = null, now = Date.now() }) {
    const id = wsIdOf(platformUrl, deviceKey), dir = wsDirOf(root, id);
    ensureDirs(dir);
    const old = readJson(join(dir, "config.json"));
    writeFileSync(join(dir, "config.json"), JSON.stringify({ platformUrl, ...(tlsPin ? { tlsPin } : {}), addedAt: Number(old.addedAt) || now }, null, 2) + "\n", { mode: 0o600 });
    writeDeviceKey(dir, deviceKey);
    return { id, dir };
}
export function migrateLegacy(root, { link = (target, path) => symlinkSync(target, path, process.platform === "win32" ? "junction" : "dir") } = {}) {
    const key = readDeviceKey(root);
    if (!key)
        return null;
    const cfg = readJson(join(root, "config.json"));
    const platformUrl = cfg.platformUrl || DEFAULTS.platformUrl;
    const id = wsIdOf(platformUrl, key), dir = wsDirOf(root, id);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (!existsSync(join(dir, "ai")) && existsSync(join(root, "ai"))) {
        try {
            link(join(root, "ai"), join(dir, "ai"));
        }
        catch {
            mkdirSync(join(dir, "ai"), { recursive: true, mode: 0o700 });
        }
    }
    for (const d of ["logs"])
        if (!existsSync(join(dir, d)))
            mkdirSync(join(dir, d), { recursive: true, mode: 0o700 });
    writeFileSync(join(dir, "config.json"), JSON.stringify({ platformUrl, ...(cfg.tlsPin ? { tlsPin: cfg.tlsPin } : {}), addedAt: 1, from: "legacy" }, null, 2) + "\n", { mode: 0o600 });
    for (const f of ["joined.json", "held.json", "state.json"])
        if (existsSync(join(root, f))) {
            try {
                renameSync(join(root, f), join(dir, f));
            }
            catch { }
        }
    for (const d of ["conv-tmp"])
        if (existsSync(join(root, d)) && !existsSync(join(dir, d))) {
            try {
                renameSync(join(root, d), join(dir, d));
            }
            catch { }
        }
    writeDeviceKey(dir, key);
    if (readDeviceKey(dir) === key)
        rmSync(join(root, "device.key"), { force: true });
    return id;
}
export const isLink = (p) => { try {
    return lstatSync(p).isSymbolicLink();
}
catch {
    return false;
} };
