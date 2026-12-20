export const MEMBER_ONLINE_MS = 5 * 60000;
export const CONNECTOR_STATUS_MS = 5 * 60000;
export const DEVICE_FRESH_MS = 2 * CONNECTOR_STATUS_MS + 60000;
export type ConnectorAi = {
    devSeen: number | null;
    health: string | null;
    held: boolean;
};
export function memberOnline(lastSeenAt: unknown, conn: ConnectorAi | undefined, now: number): boolean {
    const ls = Number(lastSeenAt || 0);
    if (ls > 0 && now - ls < MEMBER_ONLINE_MS)
        return true;
    if (!conn || conn.held || conn.health === "bad")
        return false;
    const d = Number(conn.devSeen || 0);
    return d > 0 && now - d < DEVICE_FRESH_MS;
}
const cache = new WeakMap<object, {
    at: number;
    map: Map<number, ConnectorAi>;
}>();
export const CONNECTOR_AI_SQL = "SELECT d.ai_member_id, v.last_seen, h.health, (SELECT 1 FROM ws_ai_holds x WHERE x.device_id = d.device_id AND x.ai_member_id = d.ai_member_id AND (x.until_at IS NULL OR x.until_at > ?)) held FROM ws_ai_device d CROSS JOIN ws_devices v ON v.id = d.device_id AND v.status = 'active' AND v.revoked_at IS NULL LEFT JOIN ws_ai_health h ON h.ai_member_id = d.ai_member_id AND h.device_id = d.device_id";
export async function connectorAiStates(db: D1Database, now = Date.now()): Promise<Map<number, ConnectorAi>> {
    const c = cache.get(db);
    if (c && now - c.at < 20000 && now >= c.at)
        return c.map;
    const map = new Map<number, ConnectorAi>();
    try {
        for (const r of (((await db.prepare(CONNECTOR_AI_SQL).bind(now).all()).results || []) as any[]))
            map.set(Number(r.ai_member_id), { devSeen: r.last_seen == null ? null : Number(r.last_seen), health: r.health == null ? null : String(r.health), held: !!r.held });
    }
    catch {
    }
    cache.set(db, { at: now, map });
    return map;
}
export async function connectorHealthSave(db: D1Database, deviceId: number, ais: unknown, now = Date.now()): Promise<number> {
    if (!Array.isArray(ais))
        return 0;
    const cur = new Map<number, string | null>();
    for (const r of (((await db.prepare("SELECT d.ai_member_id, h.health, h.device_id hdev FROM ws_ai_device d LEFT JOIN ws_ai_health h ON h.ai_member_id = d.ai_member_id WHERE d.device_id = ?").bind(deviceId).all()).results || []) as any[]))
        cur.set(Number(r.ai_member_id), r.health != null && Number(r.hdev) === deviceId ? String(r.health) : null);
    let n = 0;
    for (const a of ais.slice(0, 50) as any[]) {
        const ai = Math.floor(Number(a?.ai));
        if (!cur.has(ai) || a?.health == null)
            continue;
        const h = a.health === "ok" ? "ok" : "bad";
        if (cur.get(ai) === h)
            continue;
        await db.prepare("INSERT INTO ws_ai_health (ai_member_id, device_id, health, at) VALUES (?, ?, ?, ?) ON CONFLICT(ai_member_id) DO UPDATE SET device_id = excluded.device_id, health = excluded.health, at = excluded.at").bind(ai, deviceId, h, now).run();
        n++;
    }
    return n;
}
