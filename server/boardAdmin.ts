import { importJWK, SignJWT, jwtVerify } from "jose";
export const ADMIN_TICKET_AUD = "board-admin";
export const ADMIN_TICKET_TTL_SEC = 300;
export const ADMIN_IDLE_MS = 30 * 60000;
export const ADMIN_MAX_MS = 8 * 3600000;
export const ADMIN_COOKIE = "__Host-adm_s";
export type AdminTicket = {
    uid: number;
    email: string;
    jti: string;
};
export type AdminWho = {
    sid: number;
    uid: number;
    email: string;
    loginAt?: number;
};
export async function signAdminTicket(privateJwk: string, t: {
    uid: number;
    email: string;
}): Promise<string> {
    const key = await importJWK(JSON.parse(privateJwk), "EdDSA");
    return await new SignJWT({ uid: t.uid, email: t.email, mfa: true })
        .setProtectedHeader({ alg: "EdDSA" }).setAudience(ADMIN_TICKET_AUD).setIssuedAt()
        .setExpirationTime(`${ADMIN_TICKET_TTL_SEC}s`).setJti(crypto.randomUUID()).sign(key);
}
export async function verifyAdminTicket(publicJwk: string, ticket: string): Promise<AdminTicket | null> {
    try {
        const key = await importJWK(JSON.parse(publicJwk), "EdDSA");
        const { payload: p } = await jwtVerify(String(ticket || ""), key, { audience: ADMIN_TICKET_AUD, algorithms: ["EdDSA"] });
        const uid = Number(p.uid), email = String(p.email || "").toLowerCase();
        if (p.mfa !== true || !(uid > 0) || !email || !p.jti)
            return null;
        return { uid, email, jti: String(p.jti) };
    }
    catch {
        return null;
    }
}
export const ADMIN_PRE_AUD = "board-admin-pre";
export const ADMIN_STATE_COOKIE = "__Host-adm_gs";
export const ADMIN_STATE_RE = /^[0-9a-f]{32}$/;
export const ADMIN_BACK_HOST = "admin.aisupers.app";
export type AdminPre = {
    uid: number;
    email: string;
    st: string;
    jti: string;
};
export async function signAdminPre(privateJwk: string, t: {
    uid: number;
    email: string;
    st: string;
}): Promise<string> {
    const key = await importJWK(JSON.parse(privateJwk), "EdDSA");
    return await new SignJWT({ uid: t.uid, email: t.email, st: t.st })
        .setProtectedHeader({ alg: "EdDSA" }).setAudience(ADMIN_PRE_AUD).setIssuedAt()
        .setExpirationTime(`${ADMIN_TICKET_TTL_SEC}s`).setJti(crypto.randomUUID()).sign(key);
}
export async function verifyAdminPre(publicJwk: string, pre: string): Promise<AdminPre | null> {
    try {
        const key = await importJWK(JSON.parse(publicJwk), "EdDSA");
        const { payload: p } = await jwtVerify(String(pre || ""), key, { audience: ADMIN_PRE_AUD, algorithms: ["EdDSA"] });
        const uid = Number(p.uid), email = String(p.email || "").toLowerCase(), st = String(p.st || "");
        if (!(uid > 0) || !email || !ADMIN_STATE_RE.test(st) || !p.jti)
            return null;
        return { uid, email, st, jti: String(p.jti) };
    }
    catch {
        return null;
    }
}
export function publicJwkOf(privateJwk: string): string {
    const { d: _d, ...pub } = JSON.parse(privateJwk);
    return JSON.stringify(pub);
}
export async function takeAdminPre(db: D1Database, jti: string, now = Date.now()): Promise<boolean> {
    return takeAdminTicket(db, "pre:" + jti, now);
}
export function parseAdminAllow(v: string | null | undefined): {
    ids: Set<number>;
    emails: Set<string>;
} {
    const ids = new Set<number>(), emails = new Set<string>();
    for (const x of String(v || "").split(/[\s,，]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)) {
        if (/^\d+$/.test(x))
            ids.add(Number(x));
        else if (x.includes("@"))
            emails.add(x);
    }
    return { ids, emails };
}
export async function adminAllowed(db: D1Database, uid: number, email: string): Promise<boolean> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'ws_admin_allow'").first().catch(() => null);
    const a = parseAdminAllow(r?.v);
    return a.ids.has(uid) || a.emails.has(String(email || "").toLowerCase());
}
async function sha256hex(s: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function takeAdminTicket(db: D1Database, jti: string, now = Date.now()): Promise<boolean> {
    try {
        const r = await db.prepare("INSERT OR IGNORE INTO board_sso_nonces (jti, exp) VALUES (?, ?)").bind("adm:" + jti, now + ADMIN_TICKET_TTL_SEC * 1000 + 60000).run();
        return Number((r as any)?.meta?.changes || 0) === 1;
    }
    catch {
        return false;
    }
}
export async function createAdminSession(db: D1Database, who: {
    uid: number;
    email: string;
}, ip: string, now = Date.now()): Promise<string> {
    const token = "as_" + [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await db.prepare("INSERT INTO board_admin_sessions (token_hash, uid, email, ip, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(await sha256hex(token), who.uid, who.email, ip.slice(0, 64), now, now).run();
    return token;
}
export async function resolveAdminSession(db: D1Database, token: string, now = Date.now()): Promise<AdminWho | null> {
    if (!/^as_[0-9a-f]{48}$/.test(String(token || "")))
        return null;
    const s: any = await db.prepare("SELECT id, uid, email, created_at, last_seen_at, revoked_at FROM board_admin_sessions WHERE token_hash = ?")
        .bind(await sha256hex(token)).first().catch(() => null);
    if (!s || s.revoked_at)
        return null;
    if (now - Number(s.last_seen_at) > ADMIN_IDLE_MS || now - Number(s.created_at) > ADMIN_MAX_MS)
        return null;
    if (!(await adminAllowed(db, Number(s.uid), String(s.email))))
        return null;
    if (now - Number(s.last_seen_at) > 30000)
        await db.prepare("UPDATE board_admin_sessions SET last_seen_at = ? WHERE id = ?").bind(now, s.id).run().catch(() => { });
    return { sid: Number(s.id), uid: Number(s.uid), email: String(s.email), loginAt: Number(s.created_at) };
}
export async function revokeAdminSession(db: D1Database, sid: number, now = Date.now()): Promise<void> {
    await db.prepare("UPDATE board_admin_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, sid).run().catch(() => { });
}
export async function adminAudit(db: D1Database, who: AdminWho, action: string, target: string, before: unknown, after: unknown, now = Date.now()): Promise<void> {
    const j = (v: unknown) => (v === undefined ? null : JSON.stringify(v).slice(0, 4000));
    await db.prepare("INSERT INTO board_admin_audit (at, uid, email, action, target, before_json, after_json) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(now, who.uid, who.email, action.slice(0, 64), target.slice(0, 128), j(before), j(after)).run();
}
