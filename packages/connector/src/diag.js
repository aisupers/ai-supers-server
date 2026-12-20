import { existsSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, basename } from "node:path";
import { isWsDir } from "./paths.js";
import { arch, platform, release, totalmem, cpus, uptime } from "node:os";
import { redactDeep } from "./redact.js";
import { resources } from "./doctor.js";
import { VERSION } from "./api.js";
export const DIAG_DAYS = 7;
export const DIAG_MAX_LINES = 2000;
export const DIAG_MAX_BYTES = 2 * 1048576;
export function recentLog(dir, { now = Date.now(), days = DIAG_DAYS, maxLines = DIAG_MAX_LINES } = {}) {
    const since = now - days * 86400000;
    const lines = [];
    for (const f of [join(dir, "logs", "connector.log.1"), join(dir, "logs", "connector.log")]) {
        if (!existsSync(f))
            continue;
        try {
            lines.push(...readFileSync(f, "utf8").split("\n").filter(Boolean));
        }
        catch { }
    }
    let keep = false;
    const out = lines.filter((l) => {
        const t = Date.parse(l.slice(0, 24));
        if (!Number.isNaN(t))
            keep = t >= since;
        return keep;
    });
    return out.slice(-maxLines);
}
const readJson = (f) => { try {
    return JSON.parse(readFileSync(f, "utf8"));
}
catch {
    return null;
} };
const WS_LINE = /^\S+ \[([a-z0-9][a-z0-9.-]*-\d+)\] /;
export function logForWorkspace(lines, id) { return lines.filter((l) => { const m = WS_LINE.exec(l); return !m || m[1] === id; }); }
export function collectDiag({ dir, now = Date.now(), doctor = null, extra = {} } = {}) {
    const cfg = readJson(join(dir, "config.json")) || {};
    const ws = isWsDir(dir) ? basename(dir) : null;
    let res = null;
    try {
        res = resources();
    }
    catch { }
    return {
        kind: "aisupers-connector-diag", v: 1, at: new Date(now).toISOString(),
        connector: { version: VERSION, node: process.version, exec: process.execPath },
        system: { os: platform(), release: release(), arch: arch(), cpu: cpus().length, cpu_model: cpus()[0]?.model || null, mem_total_mb: Math.round(totalmem() / 1048576), uptime_h: Math.round(uptime() / 3600), ...(res || {}) },
        config: { platformUrl: cfg.platformUrl || null, sleepGuard: cfg.sleepGuard ?? null },
        state: readJson(join(dir, "state.json")),
        held: (readJson(join(dir, "held.json")) || []).length,
        doctor,
        ...(ws ? { workspace: ws } : {}),
        log: ws ? logForWorkspace(recentLog(join(dir, "..", ".."), { now }), ws) : recentLog(dir, { now }),
        ...extra,
    };
}
export function packDiag(obj, { maxBytes = DIAG_MAX_BYTES } = {}) {
    const o = redactDeep(obj);
    let json = JSON.stringify(o);
    while (Buffer.byteLength(json) > maxBytes && o.log?.length) {
        o.log = o.log.slice(Math.ceil(o.log.length / 4));
        o.log_trimmed = true;
        json = JSON.stringify(o);
    }
    const stamp = String(obj.at || new Date().toISOString()).replace(/[:.]/g, "-");
    return { name: `aisupers-diag-${stamp}.json.gz`, bytes: gzipSync(Buffer.from(json)) };
}
