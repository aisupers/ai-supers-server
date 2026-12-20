import { normBase } from "./api.js";
import { isIP } from "node:net";
export const SETTINGS = {
    autoUpdate: { kind: "bool", default: true, needsRestart: true },
    sleepGuard: { kind: "bool", default: true, needsRestart: true },
    maxParallel: { kind: "parallel", default: null, needsRestart: true },
    redactLogs: { kind: "bool", default: true, locked: true },
    platformUrl: { kind: "url", default: "https://ai.aisupers.app", needsRestart: true, onlyUnpaired: true },
};
export const PARALLEL_MAX = 16;
function current(cfg, key) {
    const s = SETTINGS[key];
    if (s.locked)
        return s.default;
    if (key === "autoUpdate" || key === "sleepGuard")
        return cfg[key] !== false;
    if (key === "maxParallel") {
        const n = Math.floor(Number(cfg.maxParallel));
        return n >= 1 && n <= PARALLEL_MAX ? n : null;
    }
    return cfg[key] ?? s.default;
}
export function isPrivateHost(hostname) {
    const h = String(hostname || "").replace(/^\[|\]$/g, "").toLowerCase();
    if (h === "localhost" || /\.(local|lan|internal|home\.arpa)$/.test(h))
        return true;
    if (isIP(h) === 4) {
        const [a, b] = h.split(".").map(Number);
        return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127);
    }
    if (isIP(h) === 6)
        return h === "::1" || /^f[cd][0-9a-f]{2}:/.test(h) || /^fe[89ab][0-9a-f]:/.test(h);
    return false;
}
export function settingsView(cfg = {}, { paired = false } = {}) {
    return Object.entries(SETTINGS).map(([key, s]) => ({
        key, kind: s.kind, value: current(cfg, key), default: s.default,
        locked: !!s.locked || (!!s.onlyUnpaired && paired), needsRestart: !!s.needsRestart,
    }));
}
export function applySetting(cfg = {}, key, raw, { paired = false } = {}) {
    const s = SETTINGS[key];
    if (!s)
        return { error: "unknown_setting" };
    if (s.locked)
        return { error: "locked" };
    if (s.onlyUnpaired && paired)
        return { error: "unpair_first" };
    const v = String(raw ?? "").trim().toLowerCase();
    const next = { ...cfg };
    if (s.kind === "bool") {
        if (!["on", "off", "true", "false", "1", "0"].includes(v))
            return { error: "bad_value" };
        next[key] = ["on", "true", "1"].includes(v);
    }
    else if (s.kind === "parallel") {
        if (v === "auto" || v === "")
            delete next.maxParallel;
        else {
            const n = Number(v);
            if (!Number.isInteger(n) || n < 1 || n > PARALLEL_MAX)
                return { error: "bad_value" };
            next.maxParallel = n;
        }
    }
    else if (s.kind === "url") {
        let u;
        try {
            u = new URL(String(raw).trim());
        }
        catch {
            return { error: "bad_value" };
        }
        if (!(u.protocol === "https:" || (u.protocol === "http:" && isPrivateHost(u.hostname))))
            return { error: "bad_value" };
        next.platformUrl = normBase(u.origin);
    }
    return { cfg: next };
}
