import { hmacHex, sha256hex } from "./board";
export const ROUTE_TICKET_TTL_SEC = 120;
export const ROUTE_TICKET_MAX_AHEAD = ROUTE_TICKET_TTL_SEC + 5;
export const ROUTE_TICKET_RE = /^rt1\.(\d{1,9})\.(\d{1,15})\.(\d{1,15})\.(\d{1,12})\.([0-9a-f]{32})\.([0-9a-f]{64})$/;
export const ROUTE_HOSTS = { intl: "ai.aisupers.app", cn: "cn.dlxai.ai" } as const;
export type RouteName = keyof typeof ROUTE_HOSTS;
export type RouteTicket = {
    ws: number;
    sessionId: number;
    memberId: number;
    exp: number;
    jti: string;
};
function randHex(n: number): string {
    return [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function sameHex(a: string, b: string): boolean {
    let d = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++)
        d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return d === 0;
}
export async function mintRouteTicket(secret: string, t: {
    ws: number;
    sessionId: number;
    memberId: number;
}, nowMs = Date.now()): Promise<string | null> {
    if (!secret || !(t.sessionId > 0) || !(t.memberId > 0) || !(t.ws >= 0))
        return null;
    const exp = Math.floor(nowMs / 1000) + ROUTE_TICKET_TTL_SEC;
    const body = `${t.ws || 0}.${t.sessionId}.${t.memberId}.${exp}.${randHex(16)}`;
    return `rt1.${body}.${await hmacHex(secret, "rt1." + body)}`;
}
export async function parseRouteTicket(secret: string, ticket: string, nowMs = Date.now()): Promise<RouteTicket | null> {
    const m = ROUTE_TICKET_RE.exec(String(ticket || ""));
    if (!m || !secret)
        return null;
    const nowS = Math.floor(nowMs / 1000), exp = Number(m[4]);
    if (exp < nowS || exp > nowS + ROUTE_TICKET_MAX_AHEAD)
        return null;
    const body = `${m[1]}.${m[2]}.${m[3]}.${m[4]}.${m[5]}`;
    if (!sameHex(await hmacHex(secret, "rt1." + body), m[6]))
        return null;
    return { ws: Number(m[1]), sessionId: Number(m[2]), memberId: Number(m[3]), exp, jti: m[5] };
}
export async function takeRouteTicket(home: D1Database, jti: string, nowMs = Date.now()): Promise<boolean> {
    try {
        const r = await home.prepare("INSERT OR IGNORE INTO board_sso_nonces (jti, exp) VALUES (?, ?)").bind("rt:" + jti, Math.floor(nowMs / 1000) + ROUTE_TICKET_MAX_AHEAD + 60).run();
        return Number((r as any)?.meta?.changes || 0) === 1;
    }
    catch {
        return false;
    }
}
export type RedeemResult = {
    ok: true;
    token: string;
    memberId: number;
    name: string;
    source: string | null;
} | {
    ok: false;
    error: string;
};
export async function redeemRouteTicket(db: D1Database, home: D1Database, t: RouteTicket, o: {
    device: string;
    ip: string;
    idleMs: number;
    maxAgeMs: number;
    nowMs?: number;
}): Promise<RedeemResult> {
    const now = o.nowMs ?? Date.now();
    if (!(await takeRouteTicket(home, t.jti, now)))
        return { ok: false, error: "这张换线票已经用过了，请回到原来的线路再切一次" };
    const q = (cols: string) => db.prepare(`SELECT s.id, s.member_id, s.created_at, s.last_seen_at, s.revoked_at${cols}, m.name, m.status FROM board_sessions s JOIN board_members m ON m.id = s.member_id WHERE s.id = ?`).bind(t.sessionId).first();
    const s: any = await q(", s.source").catch(() => q("").catch(() => null));
    if (!s || s.revoked_at || s.status !== "active" || Number(s.member_id) !== t.memberId)
        return { ok: false, error: "原来的登录已经失效，请重新登录" };
    if (now - Number(s.last_seen_at) > o.idleMs || (o.maxAgeMs > 0 && now - Number(s.created_at || 0) > o.maxAgeMs))
        return { ok: false, error: "原来的登录已经失效，请重新登录" };
    const token = "bs_" + randHex(24);
    const th = await sha256hex(token);
    await db.prepare("INSERT INTO board_sessions (member_id, token_hash, device, ip, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(t.memberId, th, String(o.device || "未知设备").slice(0, 60), String(o.ip || "").slice(0, 64), Number(s.created_at) || now, now).run();
    if (s.source != null)
        await db.prepare("UPDATE board_sessions SET source = ? WHERE token_hash = ?").bind(String(s.source), th).run().catch(() => { });
    return { ok: true, token, memberId: t.memberId, name: String(s.name || ""), source: s.source == null ? null : String(s.source) };
}
