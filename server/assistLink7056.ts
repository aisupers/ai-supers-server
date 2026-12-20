import { sha256hex } from "./connectorPair";
export const ASSIST_TTL_MS = 24 * 3600000;
export const ASSIST_ACTIONS = ["doctor", "restart", "logs"] as const;
export const ASSIST_ACTIONS_PER_HOUR = 20;
export const ASSIST_TOKEN_RE = /^as_(\d{1,9})_([0-9a-f]{64})$/;
export const assistTokenWs = (t: unknown): number | null => { const m = ASSIST_TOKEN_RE.exec(String(t ?? "")); return m ? Number(m[1]) : null; };
const ONLINE_MS = 6 * 60000;
export async function assistSchema(db: D1Database) {
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_assist_links (id INTEGER PRIMARY KEY AUTOINCREMENT, device_id INTEGER NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_by INTEGER, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, actions_hour INTEGER NOT NULL DEFAULT 0, hour_start INTEGER NOT NULL DEFAULT 0)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_ws_assist_dev ON ws_assist_links(device_id, revoked_at, expires_at)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_ws_assist_exp ON ws_assist_links(expires_at)").run();
}
function newToken(ws: number): string {
    const b = new Uint8Array(32);
    crypto.getRandomValues(b);
    return `as_${ws}_${[...b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}
export async function assistCreate(db: D1Database, ws: number, deviceId: number, byId: number, now = Date.now()): Promise<{
    token: string;
    expires_at: number;
}> {
    await assistSchema(db);
    await db.prepare("UPDATE ws_assist_links SET revoked_at = ? WHERE device_id = ? AND revoked_at IS NULL AND expires_at > ?").bind(now, deviceId, now).run();
    await db.prepare("DELETE FROM ws_assist_links WHERE expires_at < ?").bind(now - 7 * 86400e3).run();
    const token = newToken(ws), expires_at = now + ASSIST_TTL_MS;
    await db.prepare("INSERT INTO ws_assist_links (device_id, token_hash, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)").bind(deviceId, await sha256hex(token), byId, now, expires_at).run();
    return { token, expires_at };
}
export async function assistActive(db: D1Database, deviceId: number, now = Date.now()): Promise<{
    id: number;
    created_at: number;
    expires_at: number;
} | null> {
    await assistSchema(db);
    const r: any = await db.prepare("SELECT id, created_at, expires_at FROM ws_assist_links WHERE device_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1").bind(deviceId, now).first();
    return r ? { id: Number(r.id), created_at: Number(r.created_at), expires_at: Number(r.expires_at) } : null;
}
export async function assistRevoke(db: D1Database, deviceId: number, now = Date.now()): Promise<number> {
    await assistSchema(db);
    const r = await db.prepare("UPDATE ws_assist_links SET revoked_at = ? WHERE device_id = ? AND revoked_at IS NULL AND expires_at > ?").bind(now, deviceId, now).run();
    return Number(r.meta?.changes || 0);
}
export async function assistResolve(db: D1Database, token: unknown, now = Date.now()): Promise<{
    id: number;
    device_id: number;
    expires_at: number;
} | null> {
    if (!ASSIST_TOKEN_RE.test(String(token ?? "")))
        return null;
    await assistSchema(db);
    const r: any = await db.prepare("SELECT l.id, l.device_id, l.expires_at FROM ws_assist_links l JOIN ws_devices d ON d.id = l.device_id WHERE l.token_hash = ? AND l.revoked_at IS NULL AND l.expires_at > ? AND d.status = 'active'")
        .bind(await sha256hex(String(token)), now).first().catch(() => null);
    return r ? { id: Number(r.id), device_id: Number(r.device_id), expires_at: Number(r.expires_at) } : null;
}
export async function assistAction(db: D1Database, linkId: number, type: unknown, now = Date.now()): Promise<{
    frame: Record<string, unknown>;
} | {
    error: string;
}> {
    const t = String(type ?? "");
    if (!(ASSIST_ACTIONS as readonly string[]).includes(t))
        return { error: "not_allowed" };
    const hourStart = Math.floor(now / 3600000) * 3600000;
    const r = await db.prepare("UPDATE ws_assist_links SET actions_hour = CASE WHEN hour_start = ? THEN actions_hour + 1 ELSE 1 END, hour_start = ? WHERE id = ? AND (hour_start != ? OR actions_hour < ?)")
        .bind(hourStart, hourStart, linkId, hourStart, ASSIST_ACTIONS_PER_HOUR).run();
    if (!Number(r.meta?.changes || 0))
        return { error: "slow_down" };
    if (t === "doctor")
        return { frame: { t: "ctl", op: "doctor" } };
    if (t === "restart")
        return { frame: { t: "ctl", op: "restart_connector" } };
    return { frame: { t: "ctl", op: "diag", req: (now % 2000000000) + 1 } };
}
async function logTail(db: D1Database, bucket: R2Bucket | undefined, deviceId: number, now: number): Promise<{
    at: number;
    lines: string[];
} | null> {
    if (!bucket)
        return null;
    const r: any = await db.prepare("SELECT r2key, at FROM ws_device_diags WHERE device_id = ? AND at >= ? ORDER BY at DESC LIMIT 1").bind(deviceId, now - 24 * 3600000).first().catch(() => null);
    if (!r)
        return null;
    const o = await bucket.get(String(r.r2key)).catch(() => null);
    if (!o)
        return null;
    try {
        const text = await new Response(o.body!.pipeThrough(new DecompressionStream("gzip"))).text();
        const lines = (JSON.parse(text)?.log || []).filter((l: unknown) => typeof l === "string").slice(-200).map((l: string) => l.replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").slice(0, 500));
        return { at: Number(r.at), lines };
    }
    catch {
        return null;
    }
}
export async function assistView(db: D1Database, bucket: R2Bucket | undefined, link: {
    device_id: number;
    expires_at: number;
}, now = Date.now()) {
    const d: any = await db.prepare("SELECT name, os, arch, ver, last_seen FROM ws_devices WHERE id = ?").bind(link.device_id).first();
    const ais = ((((await db.prepare("SELECT a.ai_member_id, a.program FROM ws_ai_device a WHERE a.device_id = ?").bind(link.device_id).all().catch(() => ({ results: [] }))).results) || []) as any[]);
    const O = await import("./connectorOps7056");
    const ops = await O.connectorOpsGet(db, link.device_id, now).catch(() => null as any);
    const holds = new Map<number, any>((ops?.holds || []).map((h: any) => [h.ai, h]));
    const lastSeen = d?.last_seen == null ? null : Number(d.last_seen);
    return {
        device: { name: String(d?.name || ""), os: d?.os ?? null, arch: d?.arch ?? null, version: d?.ver ?? null, online: lastSeen != null && now - lastSeen < ONLINE_MS, last_seen: lastSeen },
        ais: ais.map((a) => { const h = holds.get(Number(a.ai_member_id)); return { ai: Number(a.ai_member_id), program: String(a.program || ""), hold: h ? { reason: h.reason, until: h.until, queued: h.queued, detail: h.detail } : null }; }),
        update: ops?.update ? { version: ops.update.version, available: ops.update.available, state: ops.update.state, reason: ops.update.reason } : null,
        log: await logTail(db, bucket, link.device_id, now),
        expires_at: link.expires_at,
        actions: [...ASSIST_ACTIONS],
    };
}
export function assistBase(reqUrl: string): string {
    const o = new URL(reqUrl);
    return /^(www\.)?dlxai\.ai$/i.test(o.hostname) ? "https://team.dlxai.ai" : o.origin;
}
