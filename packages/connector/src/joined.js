import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, "").trim().slice(0, n) || null;
export function joinedFrom(r) {
    if (!r)
        return null;
    const ws = r.ws_id ?? r.ws ?? null;
    return { ws_id: ws == null ? null : Number(ws), ws_name: clean(r.ws_name, 60), owner: clean(r.owner, 80) };
}
export function joinedLine(j) {
    if (!j)
        return "";
    const name = j.ws_name || (j.ws_id != null ? `#${j.ws_id}` : "?");
    const zh = `已接入「${name}」${j.owner ? `（主人 ${j.owner}）` : ""}；不是你的就运行 aisupers-connector unpair（官方技术支持不会让你把码念给他）`;
    const en = `Joined workspace "${name}"${j.owner ? ` (owner ${j.owner})` : ""}. Not yours? Run: aisupers-connector unpair (official support never asks you to read the code out to them)`;
    return `${zh}\n${en}`;
}
export function readJoined(dir) {
    try {
        const f = join(dir, "joined.json");
        return existsSync(f) ? joinedFrom(JSON.parse(readFileSync(f, "utf8"))) : null;
    }
    catch {
        return null;
    }
}
export function writeJoined(dir, r, now = Date.now()) {
    const j = joinedFrom(r);
    if (!j)
        return null;
    const old = readJoined(dir);
    if (!old || old.ws_id !== j.ws_id || old.ws_name !== j.ws_name || old.owner !== j.owner)
        writeFileSync(join(dir, "joined.json"), JSON.stringify({ ...j, at: now }) + "\n", { mode: 0o600 });
    return j;
}
export function forgetJoined(dir) { try {
    rmSync(join(dir, "joined.json"), { force: true });
}
catch { } }
