import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, normalize, sep } from "node:path";
export const INTEGRITY_FILE = "integrity.json";
const LIST_MAX = 20;
export const sha256File = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
export function buildIntegrity(root, relFiles, version) {
    const files = {};
    for (const r of [...relFiles].sort())
        if (r !== INTEGRITY_FILE)
            files[r] = sha256File(join(root, r));
    return { version: String(version || ""), files };
}
export function checkIntegrity(root, { exists = existsSync, hash = sha256File } = {}) {
    let list;
    try {
        list = JSON.parse(readFileSync(join(root, INTEGRITY_FILE), "utf8"));
    }
    catch {
        return { ok: null, why: "no integrity list (source / single-file build)" };
    }
    const missing = [], changed = [];
    let checked = 0;
    for (const [rel, want] of Object.entries(list?.files || {})) {
        const n = normalize(rel);
        if (n.startsWith("..") || n.startsWith(sep) || /^[A-Za-z]:/.test(n))
            continue;
        checked++;
        const f = join(root, n);
        if (!exists(f)) {
            missing.push(rel);
            continue;
        }
        try {
            if (hash(f) !== want)
                changed.push(rel);
        }
        catch {
            missing.push(rel);
        }
    }
    return missing.length || changed.length ? { ok: false, checked, missing: missing.slice(0, LIST_MAX), changed: changed.slice(0, LIST_MAX), bad: missing.length + changed.length } : { ok: true, checked };
}
