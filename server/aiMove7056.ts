export const MOVE_TTL_MS = 24 * 3600000;
export const MOVE_MAX_BYTES = 25 * 1048576;
export async function aiMoveSchema(db: D1Database) {
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_ai_moves (id INTEGER PRIMARY KEY AUTOINCREMENT, ai_member_id INTEGER NOT NULL, from_device INTEGER NOT NULL, to_device INTEGER NOT NULL, state TEXT NOT NULL, r2key TEXT, bytes INTEGER, by_id INTEGER, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, done_at INTEGER)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_ws_ai_moves_ai ON ws_ai_moves(ai_member_id, created_at)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_ws_ai_moves_exp ON ws_ai_moves(state, expires_at)").run();
}
export async function aiMoveStart(db: D1Database, o: {
    ai: number;
    from: number;
    to: number;
    by: number;
    now?: number;
}): Promise<{
    id: number;
} | {
    error: string;
}> {
    const now = o.now ?? Date.now(), ai = Math.floor(o.ai), from = Math.floor(o.from), to = Math.floor(o.to);
    if (!(ai > 0) || !(to > 0) || from === to)
        return { error: "bad_target" };
    await aiMoveSchema(db);
    const cur: any = await db.prepare("SELECT device_id FROM ws_ai_device WHERE ai_member_id = ?").bind(ai).first().catch(() => null);
    if (!cur || Number(cur.device_id) !== from)
        return { error: "not_on_this_computer" };
    const d: any = await db.prepare("SELECT id, via FROM ws_devices WHERE id = ? AND status = 'active'").bind(to).first().catch(() => null);
    if (!d)
        return { error: "no_target" };
    if (d.via === "mcp")
        return { error: "target_via_mcp" };
    if (await db.prepare("SELECT 1 FROM ws_ai_moves WHERE ai_member_id = ? AND state IN ('packing','ready') AND expires_at > ?").bind(ai, now).first())
        return { error: "moving" };
    const ins: any = await db.prepare("INSERT INTO ws_ai_moves (ai_member_id, from_device, to_device, state, by_id, created_at, expires_at) VALUES (?, ?, ?, 'packing', ?, ?, ?) RETURNING id").bind(ai, from, to, o.by, now, now + MOVE_TTL_MS).first();
    await db.prepare("UPDATE ws_ai_device SET device_id = ? WHERE ai_member_id = ? AND device_id = ?").bind(to, ai, from).run();
    await db.prepare("UPDATE ws_ai_pending SET device_id = ? WHERE ai_member_id = ? AND device_id = ? AND acked_at IS NULL").bind(to, ai, from).run().catch(() => { });
    return { id: Number(ins.id) };
}
export async function aiMoveNoFiles(db: D1Database, id: number, now = Date.now()) {
    await db.prepare("UPDATE ws_ai_moves SET state = 'no_files', done_at = ? WHERE id = ? AND state = 'packing'").bind(now, id).run();
}
const r2key = (ws: number, id: number) => `ai-moves/${ws}/${id}.json.gz`;
export async function aiMoveUpload(db: D1Database, bucket: R2Bucket | undefined, ws: number, deviceId: number, idIn: unknown, bytes: Uint8Array, now = Date.now()): Promise<{
    ok: true;
    ai: number;
    to: number;
} | {
    error: string;
}> {
    if (!bucket)
        return { error: "no_storage" };
    const id = Math.floor(Number(idIn));
    if (!(id > 0))
        return { error: "bad_id" };
    if (bytes.length > MOVE_MAX_BYTES)
        return { error: "too_big" };
    if (!(bytes.length > 18 && bytes[0] === 0x1f && bytes[1] === 0x8b))
        return { error: "not_gzip" };
    await aiMoveSchema(db);
    const m: any = await db.prepare("SELECT ai_member_id, to_device FROM ws_ai_moves WHERE id = ? AND from_device = ? AND state = 'packing' AND expires_at > ?").bind(id, deviceId, now).first();
    if (!m)
        return { error: "not_found" };
    await bucket.put(r2key(ws, id), bytes, { httpMetadata: { contentType: "application/gzip" } });
    const r = await db.prepare("UPDATE ws_ai_moves SET state = 'ready', r2key = ?, bytes = ? WHERE id = ? AND state = 'packing'").bind(r2key(ws, id), bytes.length, id).run();
    if (!Number(r.meta?.changes || 0))
        return { error: "not_found" };
    return { ok: true, ai: Number(m.ai_member_id), to: Number(m.to_device) };
}
export async function aiMoveDownload(db: D1Database, bucket: R2Bucket | undefined, deviceId: number, idIn: unknown, now = Date.now()): Promise<Response | null> {
    if (!bucket)
        return null;
    const id = Math.floor(Number(idIn));
    if (!(id > 0))
        return null;
    await aiMoveSchema(db);
    const m: any = await db.prepare("SELECT r2key FROM ws_ai_moves WHERE id = ? AND to_device = ? AND state = 'ready' AND expires_at > ?").bind(id, deviceId, now).first();
    if (!m?.r2key)
        return null;
    const o = await bucket.get(String(m.r2key));
    if (!o)
        return null;
    return new Response(o.body, { headers: { "Content-Type": "application/gzip", "Cache-Control": "no-store" } });
}
export async function aiMoveDone(db: D1Database, bucket: R2Bucket | undefined, deviceId: number, idIn: unknown, now = Date.now()): Promise<boolean> {
    const id = Math.floor(Number(idIn));
    if (!(id > 0))
        return false;
    await aiMoveSchema(db);
    const m: any = await db.prepare("SELECT r2key FROM ws_ai_moves WHERE id = ? AND to_device = ? AND state = 'ready'").bind(id, deviceId).first();
    if (!m)
        return false;
    await db.prepare("UPDATE ws_ai_moves SET state = 'done', done_at = ? WHERE id = ?").bind(now, id).run();
    if (bucket && m.r2key)
        await bucket.delete(String(m.r2key)).catch(() => { });
    return true;
}
export async function aiMoveSweep(db: D1Database, bucket: R2Bucket | undefined, now = Date.now()) {
    await aiMoveSchema(db);
    const old = ((((await db.prepare("SELECT id, r2key FROM ws_ai_moves WHERE state IN ('packing','ready') AND expires_at < ? LIMIT 50").bind(now).all()).results) || []) as any[]);
    for (const o of old) {
        if (bucket && o.r2key)
            await bucket.delete(String(o.r2key)).catch(() => { });
        await db.prepare("UPDATE ws_ai_moves SET state = 'expired', done_at = ? WHERE id = ?").bind(now, o.id).run();
    }
}
export async function aiMoveLast(db: D1Database, ai: number) {
    await aiMoveSchema(db);
    const r: any = await db.prepare("SELECT id, from_device, to_device, state, bytes, created_at, done_at FROM ws_ai_moves WHERE ai_member_id = ? ORDER BY id DESC LIMIT 1").bind(ai).first();
    return r ? { id: Number(r.id), from: Number(r.from_device), to: Number(r.to_device), state: String(r.state), bytes: r.bytes == null ? null : Number(r.bytes), created_at: Number(r.created_at), done_at: r.done_at == null ? null : Number(r.done_at) } : null;
}
