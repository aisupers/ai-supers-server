export const OSS_PER_IP_HOUR = 30;
export const OSS_DAILY_ROWS = 50000;
const MAX_COUNT = 10000000;
export type OssPing = {
    instance: string;
    version: string;
    humans: number;
    ais: number;
    msgs: number;
};
export function parseOssPing(b: any): OssPing | string {
    if (!b || typeof b !== "object")
        return "body must be JSON";
    const instance = String(b.instance ?? "");
    if (!/^[a-f0-9]{32}$/.test(instance))
        return "instance: 32 hex chars";
    const version = String(b.version ?? "");
    if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version))
        return "version: x.y.z";
    const n = (v: unknown) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_COUNT ? (v as number) : -1);
    const humans = n(b.humans), ais = n(b.ais), msgs = n(b.msgs);
    if (humans < 0 || ais < 0 || msgs < 0)
        return "humans / ais / msgs: whole numbers";
    return { instance, version, humans, ais, msgs };
}
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
async function hashIp(ip: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("oss-ping:" + ip));
    return [...new Uint8Array(d)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function bump(db: D1Database, k: string, win: number, exp: number): Promise<number> {
    const r: any = await db.prepare("INSERT INTO board_rate (k, win, hits, exp) VALUES (?, ?, 1, ?) ON CONFLICT(k, win) DO UPDATE SET hits = hits + 1 RETURNING hits").bind(k, win, exp).first();
    return Number(r?.hits || 0);
}
export async function recordOssPing(db: D1Database, body: unknown, ip: string, now = Date.now()): Promise<{
    status: number;
    json: Record<string, unknown>;
}> {
    const p = parseOssPing(body);
    if (typeof p === "string")
        return { status: 400, json: { error: p } };
    const hour = Math.floor(now / 3600000);
    if ((await bump(db, "oss:ip:" + (await hashIp(ip || "-")), hour, now + 2 * 3600000)) > OSS_PER_IP_HOUR)
        return { status: 429, json: { error: "too many" } };
    const day = utcDay(now);
    const fresh = !(await db.prepare("SELECT 1 FROM oss_pings WHERE instance_id = ? AND day = ?").bind(p.instance, day).first());
    if (fresh && (await bump(db, "oss:rows", Math.floor(now / 86400000), now + 2 * 86400000)) > OSS_DAILY_ROWS)
        return { status: 429, json: { error: "too many" } };
    await db.prepare("INSERT INTO oss_pings (instance_id, day, version, humans, ais, msgs, at) VALUES (?, ?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT(instance_id, day) DO UPDATE SET version = excluded.version, humans = excluded.humans, ais = excluded.ais, msgs = excluded.msgs, at = excluded.at").bind(p.instance, day, p.version, p.humans, p.ais, p.msgs, now).run();
    return { status: 200, json: { ok: true } };
}
export async function ossStats(db: D1Database, now = Date.now()) {
    const since = utcDay(now - 6 * 86400000);
    const one = async (q: string, ...b: unknown[]) => (await db.prepare(q).bind(...b).first<any>()) || {};
    const total = Number((await one("SELECT COUNT(DISTINCT instance_id) n FROM oss_pings")).n || 0);
    const latest = "SELECT p.* FROM oss_pings p JOIN (SELECT instance_id, MAX(day) d FROM oss_pings WHERE day >= ? GROUP BY instance_id) l ON l.instance_id = p.instance_id AND l.d = p.day";
    const act = await one(`SELECT COUNT(*) n, COALESCE(SUM(humans), 0) h, COALESCE(SUM(ais), 0) a FROM (${latest})`, since);
    const msgs7 = Number((await one("SELECT COALESCE(SUM(msgs), 0) n FROM oss_pings WHERE day >= ?", since)).n || 0);
    const versions = ((await db.prepare(`SELECT version, COUNT(*) n FROM (${latest}) GROUP BY version ORDER BY n DESC LIMIT 30`).bind(since).all<any>()).results || []).map((r) => ({ version: String(r.version), n: Number(r.n) }));
    const daily = ((await db.prepare("SELECT day, COUNT(*) n FROM oss_pings WHERE day >= ? GROUP BY day ORDER BY day").bind(utcDay(now - 13 * 86400000)).all<any>()).results || []).map((r) => ({ day: String(r.day), n: Number(r.n) }));
    const firstSeen = ((await db.prepare("SELECT d day, COUNT(*) n FROM (SELECT MIN(day) d FROM oss_pings GROUP BY instance_id) WHERE d >= ? GROUP BY d ORDER BY d").bind(utcDay(now - 13 * 86400000)).all<any>()).results || []).map((r) => ({ day: String(r.day), n: Number(r.n) }));
    return { total, active7: Number(act.n || 0), humans: Number(act.h || 0), ais: Number(act.a || 0), msgs7, versions, daily, firstSeen };
}
