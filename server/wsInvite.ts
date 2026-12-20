import { sha256hex } from "./board";
export const WS_INVITE_TTL_MS = 7 * 24 * 3600000;
export const WS_INVITE_RE = /^ws(\d{1,9})_(wsj_[0-9a-f]{48})$/;
function token(): string {
    const raw = new Uint8Array(24);
    crypto.getRandomValues(raw);
    return "wsj_" + [...raw].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export async function newInviteLink(db: D1Database, memberId: number, now = Date.now()): Promise<{
    code: string;
    expiresAt: number;
}> {
    await revokeInvites(db, memberId, now);
    const code = token(), expiresAt = now + WS_INVITE_TTL_MS;
    await db.prepare("INSERT INTO ws_invite_links (member_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(memberId, await sha256hex(code), now, expiresAt).run();
    return { code, expiresAt };
}
export async function revokeInvites(db: D1Database, memberId: number, now = Date.now()): Promise<void> {
    await db.prepare("UPDATE ws_invite_links SET revoked_at = ? WHERE member_id = ? AND used_at IS NULL AND revoked_at IS NULL").bind(now, memberId).run();
}
export async function pendingInvites(db: D1Database, now = Date.now()): Promise<Map<number, number>> {
    const rs = ((await db.prepare("SELECT member_id, expires_at FROM ws_invite_links WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at > ?").bind(now).all().catch(() => ({ results: [] }))).results || []) as any[];
    return new Map(rs.map((r) => [Number(r.member_id), Number(r.expires_at)]));
}
export async function peekInvite(db: D1Database, code: string, now = Date.now()): Promise<number | null> {
    const m: any = await db.prepare("SELECT b.id FROM ws_invite_links l JOIN board_members b ON b.id = l.member_id WHERE l.token_hash = ? AND l.used_at IS NULL AND l.revoked_at IS NULL AND l.expires_at > ? AND b.status = 'active' AND b.kind = 'client'").bind(await sha256hex(code), now).first().catch(() => null);
    return m ? Number(m.id) : null;
}
export async function consumeInvite(db: D1Database, code: string, now = Date.now()): Promise<number | null> {
    const row: any = await db.prepare("SELECT id, member_id FROM ws_invite_links WHERE token_hash = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?").bind(await sha256hex(code), now).first().catch(() => null);
    if (!row)
        return null;
    const r: any = await db.prepare("UPDATE ws_invite_links SET used_at = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL").bind(now, Number(row.id)).run();
    if (Number(r?.meta?.changes || 0) !== 1)
        return null;
    const m: any = await db.prepare("SELECT id FROM board_members WHERE id = ? AND status = 'active' AND kind = 'client'").bind(Number(row.member_id)).first().catch(() => null);
    return m ? Number(m.id) : null;
}
export async function kickForRelink(db: any, memberId: number, now: number): Promise<boolean> {
    const live: any = await db.prepare("SELECT COUNT(*) n FROM board_sessions WHERE member_id = ? AND revoked_at IS NULL").bind(memberId).first().catch(() => null);
    if (!(Number(live?.n || 0) > 0))
        return false;
    await db.prepare("UPDATE board_sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, memberId).run();
    await db.prepare("UPDATE board_devices SET revoked_at = ?, revoked_reason = 'relinked' WHERE member_id = ? AND revoked_at IS NULL").bind(now, memberId).run().catch(() => { });
    return true;
}
export function exportVisible(channel: string, memberId: number | null | undefined): boolean {
    const p = String(channel || "").split(":");
    return p[0] !== "x" || (memberId != null && (p[1] === String(memberId) || p[2] === String(memberId)));
}
