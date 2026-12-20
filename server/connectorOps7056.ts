export const DIAG_MAX = 2 * 1024 * 1024, DIAG_KEEP_MS = 7 * 86400e3;
const S = (v: unknown, n: number) => String(v ?? "").replace(/[^\w.\-+ :]/g, "").slice(0, n);
export async function connectorOpsSchema(db: D1Database) {
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_device_diags (id INTEGER PRIMARY KEY AUTOINCREMENT, device_id INTEGER NOT NULL, req INTEGER, size INTEGER NOT NULL, r2key TEXT NOT NULL, at INTEGER NOT NULL)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_ws_device_diags ON ws_device_diags(device_id, at)").run();
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_device_update (device_id INTEGER PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)").run();
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_device_settings (device_id INTEGER PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)").run();
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_device_health (device_id INTEGER PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)").run();
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_device_limit (device_id INTEGER PRIMARY KEY, max_parallel INTEGER, by_id INTEGER, at INTEGER NOT NULL)").run();
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_ai_holds (device_id INTEGER NOT NULL, ai_member_id INTEGER NOT NULL, reason TEXT NOT NULL, until_at INTEGER, queued INTEGER, detail TEXT, at INTEGER NOT NULL, PRIMARY KEY (device_id, ai_member_id))").run();
}
export const isGzip = (b: Uint8Array) => b.length > 18 && b[0] === 0x1f && b[1] === 0x8b;
export async function connectorDiagSave(db: D1Database, bucket: R2Bucket | undefined, ws: number, deviceId: number, reqIn: unknown, bytes: Uint8Array, now = Date.now()): Promise<{
    ok: true;
    id: number;
} | {
    error: string;
}> {
    if (!bucket)
        return { error: "no_storage" };
    if (!bytes.byteLength || bytes.byteLength > DIAG_MAX)
        return { error: "too_big" };
    if (!isGzip(bytes))
        return { error: "not_gzip" };
    await connectorOpsSchema(db);
    const old = (((await db.prepare("SELECT id, r2key FROM ws_device_diags WHERE at < ? LIMIT 50").bind(now - DIAG_KEEP_MS).all()).results) || []) as any[];
    for (const o of old) {
        await bucket.delete(String(o.r2key)).catch(() => { });
        await db.prepare("DELETE FROM ws_device_diags WHERE id = ?").bind(o.id).run();
    }
    const req = Math.floor(Number(reqIn));
    const rq = req > 0 && req < 2 ** 31 ? req : null;
    const key = `connector-diag/${ws}/${deviceId}/${now}-${crypto.randomUUID().slice(0, 8)}.json.gz`;
    await bucket.put(key, bytes, { httpMetadata: { contentType: "application/gzip" } });
    const r: any = await db.prepare("INSERT INTO ws_device_diags (device_id, req, size, r2key, at) VALUES (?, ?, ?, ?, ?) RETURNING id").bind(deviceId, rq, bytes.byteLength, key, now).first();
    return { ok: true, id: Number(r.id) };
}
export async function connectorDiagList(db: D1Database, deviceId: number, now = Date.now()) {
    await connectorOpsSchema(db);
    return ((((await db.prepare("SELECT id, req, size, at FROM ws_device_diags WHERE device_id = ? AND at >= ? ORDER BY at DESC LIMIT 20").bind(deviceId, now - DIAG_KEEP_MS).all()).results) || []) as any[]).map((r) => ({ id: Number(r.id), req: r.req == null ? null : Number(r.req), size: Number(r.size), at: Number(r.at) }));
}
export async function connectorDiagGet(db: D1Database, bucket: R2Bucket | undefined, deviceId: number, idIn: unknown, now = Date.now()): Promise<Response | null> {
    const id = Math.floor(Number(idIn));
    if (!(id > 0) || !bucket)
        return null;
    await connectorOpsSchema(db);
    const r: any = await db.prepare("SELECT r2key, at FROM ws_device_diags WHERE id = ? AND device_id = ?").bind(id, deviceId).first();
    if (!r || Number(r.at) < now - DIAG_KEEP_MS)
        return null;
    const o = await bucket.get(String(r.r2key));
    if (!o)
        return null;
    return new Response(o.body, { headers: { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="aisupers-connector-diag-${deviceId}-${id}.json.gz"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
export function connectorUpdateClean(u: any): Record<string, unknown> | null {
    if (!u || typeof u !== "object")
        return null;
    const st = ["trying", "done", "rolled_back", "failed"].includes(String(u.state)) ? String(u.state) : null;
    return { version: S(u.version, 24) || null, available: S(u.available, 24) || null, managed: !!u.managed, state: st, from: S(u.from, 24) || null, to: S(u.to, 24) || null, reason: String(u.reason ?? "").replace(/[\u0000-\u001f<>]/g, " ").slice(0, 200) || null };
}
export const UPDATE_TRIAL_GRACE_MS = 3 * 60000;
export function connectorUpdateView(u: any, now = Date.now()): any {
    if (!u || u.state !== "trying" || !u.to || u.version !== u.to)
        return u;
    return now - Number(u.at || 0) >= UPDATE_TRIAL_GRACE_MS ? { ...u, state: "done" } : u;
}
export async function connectorUpdateSave(db: D1Database, deviceId: number, u: unknown, now = Date.now()) {
    const c = connectorUpdateClean(u);
    if (!c)
        return;
    await connectorOpsSchema(db);
    await db.prepare("INSERT INTO ws_device_update (device_id, data, at) VALUES (?, ?, ?) ON CONFLICT(device_id) DO UPDATE SET data = excluded.data, at = excluded.at").bind(deviceId, JSON.stringify(c), now).run();
}
export function connectorSettingsClean(v: any): {
    autoUpdate: boolean;
    sleepGuard: boolean;
    maxParallel: number | null;
    redactLogs: true;
} | null {
    if (!v || typeof v !== "object")
        return null;
    const n = Math.floor(Number(v.maxParallel));
    return { autoUpdate: v.autoUpdate !== false, sleepGuard: v.sleepGuard !== false, maxParallel: n >= 1 && n <= 16 ? n : null, redactLogs: true };
}
export async function connectorSettingsSave(db: D1Database, deviceId: number, v: unknown, now = Date.now()) {
    const c = connectorSettingsClean(v);
    if (!c)
        return;
    await connectorOpsSchema(db);
    await db.prepare("INSERT INTO ws_device_settings (device_id, data, at) VALUES (?, ?, ?) ON CONFLICT(device_id) DO UPDATE SET data = excluded.data, at = excluded.at WHERE ws_device_settings.data != excluded.data").bind(deviceId, JSON.stringify(c), now).run();
}
export async function connectorHealthSave(db: D1Database, deviceId: number, safe: any, integrity: any = null, now = Date.now()) {
    await connectorOpsSchema(db);
    const data: Record<string, unknown> = {};
    if (safe && typeof safe === "object")
        data.safe_mode = { crashes: Math.max(0, Math.min(99, Math.floor(Number(safe.crashes) || 0))) };
    if (integrity && typeof integrity === "object" && integrity.ok === false) {
        const files = (Array.isArray(integrity.files) ? integrity.files : []).slice(0, 10).map((f: unknown) => String(f).replace(/[^\w./@-]/g, "").slice(0, 80)).filter(Boolean);
        data.integrity = { ok: false, bad: Math.max(1, Math.min(9999, Math.floor(Number(integrity.bad) || files.length || 1))), files };
    }
    if (!Object.keys(data).length) {
        await db.prepare("DELETE FROM ws_device_health WHERE device_id = ?").bind(deviceId).run();
        return;
    }
    await db.prepare("INSERT INTO ws_device_health (device_id, data, at) VALUES (?, ?, ?) ON CONFLICT(device_id) DO UPDATE SET data = excluded.data, at = excluded.at WHERE ws_device_health.data != excluded.data").bind(deviceId, JSON.stringify(data), now).run();
}
export async function connectorOpsGet(db: D1Database, deviceId: number, now = Date.now()) {
    await connectorOpsSchema(db);
    const u: any = await db.prepare("SELECT data, at FROM ws_device_update WHERE device_id = ?").bind(deviceId).first();
    let upd: any = null;
    try {
        upd = u ? { ...JSON.parse(String(u.data)), at: Number(u.at) } : null;
    }
    catch {
        upd = null;
    }
    upd = connectorUpdateView(upd, now);
    const st: any = await db.prepare("SELECT data FROM ws_device_settings WHERE device_id = ?").bind(deviceId).first().catch(() => null);
    let settings: any = null;
    try {
        settings = st ? JSON.parse(String(st.data)) : null;
    }
    catch {
        settings = null;
    }
    const hr: any = await db.prepare("SELECT data FROM ws_device_health WHERE device_id = ?").bind(deviceId).first().catch(() => null);
    let health: any = null;
    try {
        health = hr ? JSON.parse(String(hr.data)) : null;
    }
    catch {
        health = null;
    }
    return { update: upd, diags: await connectorDiagList(db, deviceId, now), holds: await connectorHoldsGet(db, deviceId), settings, health, limit: await connectorLimitGet(db, deviceId), ais: await connectorDeviceAis(db, deviceId) };
}
export function connectorOpsFrame(op: unknown, hoursIn: unknown, now = Date.now()): Record<string, unknown> | null {
    if (op === "diag")
        return { t: "ctl", op: "diag", req: (now % 2000000000) + 1 };
    if (op === "update_now")
        return { t: "ctl", op: "update_now" };
    if (op === "restart")
        return { t: "ctl", op: "restart_connector" };
    if (op === "update_defer") {
        const h = Math.floor(Number(hoursIn));
        return { t: "ctl", op: "update_defer", hours: h >= 1 && h <= 168 ? h : 24 };
    }
    return null;
}
export const LIMIT_MAX = 16;
export function connectorLimitClean(n: unknown): number | null | undefined {
    if (n === null || n === "auto" || n === "")
        return null;
    const v = Number(n);
    return Number.isInteger(v) && v >= 1 && v <= LIMIT_MAX ? v : undefined;
}
export async function connectorLimitSet(db: D1Database, deviceId: number, n: number | null, byId: number, now = Date.now()) {
    await connectorOpsSchema(db);
    if (n == null)
        await db.prepare("DELETE FROM ws_device_limit WHERE device_id = ?").bind(deviceId).run();
    else
        await db.prepare("INSERT INTO ws_device_limit (device_id, max_parallel, by_id, at) VALUES (?, ?, ?, ?) ON CONFLICT(device_id) DO UPDATE SET max_parallel = excluded.max_parallel, by_id = excluded.by_id, at = excluded.at").bind(deviceId, n, byId, now).run();
}
export async function connectorLimitGet(db: D1Database, deviceId: number): Promise<number | null> {
    const r: any = await db.prepare("SELECT max_parallel FROM ws_device_limit WHERE device_id = ?").bind(deviceId).first().catch(() => null);
    const n = Number(r?.max_parallel);
    return Number.isInteger(n) && n >= 1 && n <= LIMIT_MAX ? n : null;
}
export async function connectorRestartAiFrame(db: D1Database, deviceId: number, aiIn: unknown): Promise<Record<string, unknown> | null> {
    const ai = Math.floor(Number(aiIn));
    if (!(ai > 0))
        return null;
    const r = await db.prepare("SELECT 1 FROM ws_ai_device WHERE ai_member_id = ? AND device_id = ?").bind(ai, deviceId).first().catch(() => null);
    return r ? { t: "ctl", op: "restart_ai", ai } : null;
}
export async function connectorDeviceAis(db: D1Database, deviceId: number): Promise<{
    ai: number;
    name: string | null;
    program: string;
}[]> {
    const rs = (((await db.prepare("SELECT a.ai_member_id ai, a.program, m.name FROM ws_ai_device a LEFT JOIN board_members m ON m.id = a.ai_member_id WHERE a.device_id = ? ORDER BY a.ai_member_id").bind(deviceId).all().catch(() => ({ results: [] }))).results) || []) as any[];
    return rs.map((r) => ({ ai: Number(r.ai), name: r.name ?? null, program: String(r.program || "") }));
}
export const HOLD_REASONS = ["rate_limit", "context", "stuck", "auth", "spawn"] as const;
export async function connectorHoldsSave(db: D1Database, deviceId: number, ais: unknown, now = Date.now()) {
    if (!Array.isArray(ais))
        return;
    await connectorOpsSchema(db);
    const mine = new Set((((await db.prepare("SELECT ai_member_id FROM ws_ai_device WHERE device_id = ?").bind(deviceId).all().catch(() => ({ results: [] }))).results) || []).map((r: any) => Number(r.ai_member_id)));
    for (const a of ais.slice(0, 50) as any[]) {
        const ai = Math.floor(Number(a?.ai));
        if (!(ai !== 0 && Number.isFinite(ai)) || !mine.has(ai))
            continue;
        const h = a?.hold;
        if (!h || typeof h !== "object" || !(HOLD_REASONS as readonly string[]).includes(String(h.reason))) {
            await db.prepare("DELETE FROM ws_ai_holds WHERE device_id = ? AND ai_member_id = ?").bind(deviceId, ai).run();
            continue;
        }
        const until = Number(h.until) > 0 && Number(h.until) < now + 30 * 86400e3 ? Math.floor(Number(h.until)) : null, q = Math.max(0, Math.min(9999, Math.floor(Number(h.queued) || 0)));
        await db.prepare("INSERT INTO ws_ai_holds (device_id, ai_member_id, reason, until_at, queued, detail, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(device_id, ai_member_id) DO UPDATE SET reason = excluded.reason, until_at = excluded.until_at, queued = excluded.queued, detail = excluded.detail, at = excluded.at")
            .bind(deviceId, ai, String(h.reason), until, q, String(h.detail ?? "").replace(/[\u0000-\u001f<>]/g, " ").slice(0, 200) || null, now).run();
    }
}
export async function connectorHoldsGet(db: D1Database, deviceId: number) {
    await connectorOpsSchema(db);
    return ((((await db.prepare("SELECT ai_member_id, reason, until_at, queued, detail, at FROM ws_ai_holds WHERE device_id = ? ORDER BY at DESC LIMIT 50").bind(deviceId).all()).results) || []) as any[])
        .map((r) => ({ ai: Number(r.ai_member_id), reason: String(r.reason), until: r.until_at == null ? null : Number(r.until_at), queued: Number(r.queued) || 0, detail: r.detail ? String(r.detail) : null, at: Number(r.at) }));
}
