import { sha256hex } from "./connectorPair";
export const AI_KEY_TTL_MS = 5 * 60000;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)));
export const AI_KEY_RE = /^(ws\d{1,9}_)?bk_[0-9a-f]{48}$/;
export async function aiKeySchema(db: D1Database) {
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_ai_key_log (id TEXT PRIMARY KEY, ai_member_id INTEGER NOT NULL, device_id INTEGER NOT NULL, why TEXT, by_id INTEGER, sent_at INTEGER NOT NULL, acked_at INTEGER)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_ws_ai_key_log_ai ON ws_ai_key_log(ai_member_id, sent_at)").run();
}
export async function aiKeyRotate(db: D1Database, ws: number, aiId: number): Promise<{
    boardKey: string;
} | {
    error: string;
}> {
    const m: any = await db.prepare("SELECT id, kind, status FROM board_members WHERE id = ?").bind(aiId).first().catch(() => null);
    if (!m || m.status !== "active" || !["dev", "lead", "tester"].includes(String(m.kind)))
        return { error: "not_ai" };
    if (await db.prepare("SELECT 1 FROM ws_ai_members WHERE member_id = ?").bind(aiId).first().catch(() => null))
        return { error: "hosted_ai" };
    const raw = new Uint8Array(24);
    crypto.getRandomValues(raw);
    const inner = "bk_" + hex(raw);
    const r = await db.prepare("UPDATE board_members SET key_hash = ? WHERE id = ? AND status = 'active'").bind(await sha256hex(inner), aiId).run();
    if (!Number(r.meta?.changes || 0))
        return { error: "not_ai" };
    return { boardKey: ws > 0 ? `ws${ws}_${inner}` : inner };
}
export async function aiKeyFrame(keyHash: string, f: {
    device: number;
    ai: number;
    id: string;
    exp: number;
}, boardKey: string): Promise<Record<string, unknown>> {
    const aesRaw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${keyHash}|ai_key`));
    const aes = await crypto.subtle.importKey("raw", aesRaw, { name: "AES-GCM" }, false, ["encrypt"]);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(`${f.device}|${f.ai}|${f.id}|${f.exp}`) }, aes, new TextEncoder().encode(boardKey));
    const ivB = b64(iv), ctB = b64(ct);
    const hk = await crypto.subtle.importKey("raw", new TextEncoder().encode(keyHash), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = hex(await crypto.subtle.sign("HMAC", hk, new TextEncoder().encode(`ai_key|${f.device}|${f.ai}|${f.id}|${f.exp}|${ivB}|${ctB}`)));
    return { t: "ai_key", device: f.device, ai: f.ai, id: f.id, exp: f.exp, iv: ivB, ct: ctB, sig };
}
export async function deliverAiKey(o: {
    env: any;
    db: D1Database;
    ws: number;
    deviceId: number;
    aiId: number;
    boardKey: string;
    why: string;
    byId: number;
    now?: number;
    push?: (env: any, ws: number | null, deviceId: number, frame: Record<string, unknown>) => Promise<number>;
}): Promise<{
    ok: true;
    delivered: boolean;
    id: string;
} | {
    error: string;
}> {
    const now = o.now ?? Date.now();
    if (!AI_KEY_RE.test(o.boardKey))
        return { error: "bad_key" };
    const d: any = await o.db.prepare("SELECT id, key_hash, via FROM ws_devices WHERE id = ? AND status = 'active'").bind(o.deviceId).first().catch(() => null);
    if (!d)
        return { error: "no_device" };
    if (d.via === "mcp")
        return { error: "via_mcp" };
    if (!(await o.db.prepare("SELECT 1 FROM ws_ai_device WHERE ai_member_id = ? AND device_id = ?").bind(o.aiId, o.deviceId).first().catch(() => null)))
        return { error: "not_on_device" };
    const id = hex(crypto.getRandomValues(new Uint8Array(16)));
    const frame = await aiKeyFrame(String(d.key_hash), { device: o.deviceId, ai: o.aiId, id, exp: now + AI_KEY_TTL_MS }, o.boardKey);
    await aiKeySchema(o.db);
    await o.db.prepare("INSERT INTO ws_ai_key_log (id, ai_member_id, device_id, why, by_id, sent_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, o.aiId, o.deviceId, String(o.why).slice(0, 40), o.byId, now).run();
    const push = o.push ?? (async (env, ws, dev, f) => (await import("./boardHub")).pushDeviceFrame(env, ws, dev, f));
    const sent = await push(o.env, o.ws || null, o.deviceId, frame).catch(() => 0);
    return { ok: true, delivered: sent > 0, id };
}
export async function aiKeyAck(db: D1Database, deviceId: number, id: unknown, now = Date.now()): Promise<boolean> {
    if (!/^[0-9a-f]{32}$/.test(String(id ?? "")))
        return false;
    await aiKeySchema(db);
    const r = await db.prepare("UPDATE ws_ai_key_log SET acked_at = ? WHERE id = ? AND device_id = ? AND acked_at IS NULL").bind(now, String(id), deviceId).run();
    return Number(r.meta?.changes || 0) > 0;
}
