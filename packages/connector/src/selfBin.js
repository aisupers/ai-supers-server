import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
export const SELF_BIN_DIR = "self-bin";
const shQuote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
export function shimText(cmd, platform = process.platform) {
    if (platform === "win32")
        return `@echo off\r\n${cmd.map((p) => `"${String(p).replace(/"/g, "")}"`).join(" ")} %*\r\n`;
    return `#!/bin/sh\nexec ${cmd.map(shQuote).join(" ")} "$@"\n`;
}
export function writeSelfShim(dir, cmd, { platform = process.platform } = {}) {
    if (!Array.isArray(cmd) || !cmd.length || !cmd.every((p) => typeof p === "string" && p))
        return null;
    try {
        const d = join(dir, SELF_BIN_DIR);
        if (!existsSync(d))
            mkdirSync(d, { recursive: true, mode: 0o700 });
        const f = join(d, platform === "win32" ? "aisupers-connector.cmd" : "aisupers-connector");
        const text = shimText(cmd, platform);
        if (!existsSync(f) || readFileSync(f, "utf8") !== text)
            writeFileSync(f, text, { mode: 0o755 });
        if (platform !== "win32")
            try {
                chmodSync(f, 0o755);
            }
            catch { }
        return d;
    }
    catch {
        return null;
    }
}
export function withSelfFirst(env, first, platform = process.platform) {
    const out = { ...(env || {}) };
    if (!first)
        return out;
    const sep = platform === "win32" ? ";" : ":";
    const key = Object.keys(out).find((k) => k.toUpperCase() === "PATH") || "PATH";
    const same = (a) => (platform === "win32" ? a.toLowerCase() === first.toLowerCase() : a === first);
    const rest = String(out[key] ?? "").split(sep).filter((p) => p && !same(p));
    out[key] = [first, ...rest].join(sep);
    return out;
}
