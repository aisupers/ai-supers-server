import { sha256hex } from "./board";
export const WS_EMAIL_INVITE_TTL_MS = 7 * 24 * 3600000;
export const WS_EMAIL_INVITE_RE = /^ws(\d{1,9})_(wse_[0-9a-f]{48})$/;
export { WS_EMAIL_INVITE_SCHEMA } from "./wsEmailInviteSchema";
export const normEmail = (x: unknown): string => {
    const e = String(x || "").trim().toLowerCase();
    return e.length <= 200 && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e) ? e : "";
};
export const maskEmail = (e: string): string => String(e || "").replace(/^(.{2}).*(@.*)$/, "$1***$2");
function token(): string {
    const raw = new Uint8Array(24);
    crypto.getRandomValues(raw);
    return "wse_" + [...raw].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export async function createEmailInvite(db: D1Database, o: {
    memberId: number;
    email: string;
    purpose?: "invite" | "bind";
    roleLabel?: string | null;
    now?: number;
}): Promise<{
    code: string;
    expiresAt: number;
}> {
    const now = o.now ?? Date.now();
    await revokeEmailInvites(db, o.memberId, now);
    const code = token(), expiresAt = now + WS_EMAIL_INVITE_TTL_MS;
    await db.prepare("INSERT INTO ws_email_invites (member_id, email, token_hash, purpose, role_label, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(o.memberId, o.email, await sha256hex(code), o.purpose || "invite", o.roleLabel || null, now, expiresAt).run();
    return { code, expiresAt };
}
export async function revokeEmailInvites(db: D1Database, memberId: number, now = Date.now()): Promise<void> {
    await db.prepare("UPDATE ws_email_invites SET revoked_at = ? WHERE member_id = ? AND used_at IS NULL AND revoked_at IS NULL").bind(now, memberId).run().catch(() => { });
}
export async function peekEmailInvite(db: D1Database, code: string, now = Date.now()): Promise<{
    memberId: number;
    email: string;
    purpose: string;
} | null> {
    const r: any = await db.prepare("SELECT i.member_id, i.email, i.purpose FROM ws_email_invites i JOIN board_members m ON m.id = i.member_id WHERE i.token_hash = ? AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > ? AND m.status = 'active' AND m.kind = 'client'")
        .bind(await sha256hex(code), now).first().catch(() => null);
    return r ? { memberId: Number(r.member_id), email: String(r.email), purpose: String(r.purpose || "invite") } : null;
}
export type AcceptResult = {
    ok: true;
    memberId: number;
    purpose: string;
} | {
    ok: false;
    why: "bad" | "email";
    email?: string;
};
export async function acceptEmailInvite(o: {
    db: D1Database;
    control: D1Database;
    ws: number;
    code: string;
    email: string;
    openId: string;
    now?: number;
}): Promise<AcceptResult> {
    const now = o.now ?? Date.now();
    const h = await sha256hex(o.code);
    const row: any = await o.db.prepare("SELECT i.id, i.member_id, i.email, i.purpose FROM ws_email_invites i JOIN board_members m ON m.id = i.member_id WHERE i.token_hash = ? AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > ? AND m.status = 'active' AND m.kind = 'client'")
        .bind(h, now).first().catch(() => null);
    if (!row)
        return { ok: false, why: "bad" };
    const want = normEmail(row.email), got = normEmail(o.email);
    if (!got || got !== want)
        return { ok: false, why: "email", email: maskEmail(want) };
    const u: any = await o.db.prepare("UPDATE ws_email_invites SET used_at = ?, used_by_open_id = ? WHERE id = ? AND used_at IS NULL AND revoked_at IS NULL").bind(now, o.openId, Number(row.id)).run();
    if (Number(u?.meta?.changes || 0) !== 1)
        return { ok: false, why: "bad" };
    const memberId = Number(row.member_id);
    await o.control.prepare("INSERT INTO ws_member_links (platform_open_id, email, workspace_id, member_id, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(platform_open_id, workspace_id) DO UPDATE SET member_id = excluded.member_id, email = excluded.email, last_login_at = excluded.last_login_at")
        .bind(o.openId, got, o.ws, memberId, now, now).run();
    if (String(row.purpose) === "bind") {
        const raw = new Uint8Array(24);
        crypto.getRandomValues(raw);
        const dead = "revoked_" + [...raw].map((x) => x.toString(16).padStart(2, "0")).join("");
        await o.db.prepare("UPDATE board_members SET key_hash = ? WHERE id = ?").bind(await sha256hex(dead), memberId).run();
        await o.db.prepare("UPDATE board_sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL").bind(now, memberId).run().catch(() => { });
        await o.db.prepare("UPDATE board_devices SET revoked_at = ?, revoked_reason = 'email_bound' WHERE member_id = ? AND revoked_at IS NULL").bind(now, memberId).run().catch(() => { });
        await o.db.prepare("UPDATE ws_invite_links SET revoked_at = ? WHERE member_id = ? AND used_at IS NULL AND revoked_at IS NULL").bind(now, memberId).run().catch(() => { });
    }
    return { ok: true, memberId, purpose: String(row.purpose) };
}
export async function memberLinksOf(control: D1Database, openId: string, email: string): Promise<Array<{
    ws: number;
    memberId: number;
    openId: string;
}>> {
    let rs = ((await control.prepare("SELECT platform_open_id, workspace_id, member_id FROM ws_member_links WHERE platform_open_id = ?").bind(openId).all().catch(() => ({ results: [] }))).results || []) as any[];
    const em = normEmail(email);
    if (!rs.length && em && openId.startsWith("google_")) {
        const old = ((await control.prepare("SELECT platform_open_id, workspace_id, member_id FROM ws_member_links WHERE email = ? AND platform_open_id LIKE 'email:%'").bind(em).all().catch(() => ({ results: [] }))).results || []) as any[];
        for (const r of old)
            await control.prepare("UPDATE OR IGNORE ws_member_links SET platform_open_id = ? WHERE platform_open_id = ? AND workspace_id = ?").bind(openId, String(r.platform_open_id), Number(r.workspace_id)).run().catch(() => { });
        rs = old.map((r) => ({ ...r, platform_open_id: openId }));
    }
    const seen = new Set<number>(), out: Array<{
        ws: number;
        memberId: number;
        openId: string;
    }> = [];
    for (const r of rs) {
        const ws = Number(r.workspace_id);
        if (seen.has(ws))
            continue;
        seen.add(ws);
        out.push({ ws, memberId: Number(r.member_id), openId: String(r.platform_open_id) });
    }
    return out;
}
export function mailSafeName(x: unknown, fallback: string): string {
    const t = String(x || "")
        .replace(/[a-z][a-z0-9+.-]*:\/\/\S*/gi, " ")
        .replace(/\S+@\S+/g, " ")
        .replace(/(?:[a-z0-9\u00a1-\uffff-]+[.。．｡])+[a-z\u00a1-\uffff]{2,}\S*/gi, " ")
        .replace(/www\S*/gi, " ")
        .replace(/[<>"'`]/g, " ")
        .replace(/\s+/g, " ").trim().slice(0, 30);
    return t || fallback;
}
export function inviteMail(lang: "zh" | "en", o0: {
    wsName: string;
    inviter: string;
    email: string;
    url: string;
    bind?: boolean;
}) {
    const o = { ...o0, wsName: mailSafeName(o0.wsName, lang === "zh" ? "工作台" : "workspace"), inviter: mailSafeName(o0.inviter, lang === "zh" ? "工作台主人" : "The workspace owner") };
    if (lang === "zh")
        return o.bind
            ? { subject: `绑定邮箱：以后用 DlxAi 账号登录「${o.wsName}」`, cta: "绑定并登录", url: o.url, lines: ["你好：", `你在 AI 超级 App 工作台「${o.wsName}」申请绑定这个邮箱（${o.email}）。`, "点下面的按钮，用这个邮箱的 DlxAi 账号登录（没有就先注册一个，和 dlxai.ai 同一个账号）。绑好后，原来那把钥匙作废，以后都用账号登录。", "链接 7 天内有效、只能用一次。不是你本人操作的话，忽略这封信就好。"] }
            : { subject: `${o.inviter} 邀请你加入 AI 超级 App 工作台「${o.wsName}」`, cta: "接受邀请", url: o.url, lines: ["你好：", `${o.inviter} 邀请你以员工身份加入 AI 超级 App 工作台「${o.wsName}」。`, `点下面的按钮，用这个邮箱（${o.email}）的 DlxAi 账号登录；还没有账号就当场注册一个（和 dlxai.ai 同一个账号），登好就直接进这个工作台。`, "链接 7 天内有效、只能用一次，只认这个邮箱。"] };
    return o.bind
        ? { subject: `Confirm your email to sign in to "${o.wsName}" with your DlxAi account`, cta: "Confirm and sign in", url: o.url, lines: ["Hi,", `You asked to link this email (${o.email}) to your seat in the AI Supers App workspace "${o.wsName}".`, "Tap the button and sign in with the DlxAi account for this email (sign up first if you don't have one — it's the same account as dlxai.ai). Once linked, your old key stops working and you'll sign in with your account from now on.", "The link works once and expires in 7 days. If this wasn't you, just ignore this email."] }
        : { subject: `${o.inviter} invited you to the AI Supers App workspace "${o.wsName}"`, cta: "Accept invitation", url: o.url, lines: ["Hi,", `${o.inviter} invited you to join the AI Supers App workspace "${o.wsName}" as a team member.`, `Tap the button and sign in with the DlxAi account for this email (${o.email}). No account yet? Sign up right there — it's the same account as dlxai.ai. You'll land straight in the workspace.`, "The link works once, expires in 7 days and only accepts this email."] };
}
export function accountDisplayName(name: unknown, email: unknown): string {
    const clean = (x: unknown) => String(x ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff<>"'`@（）()]/g, " ").replace(/\s+/g, " ").trim().slice(0, 64);
    return clean(name) || clean(String(email ?? "").split("@")[0]) || "同事";
}
export async function syncMemberName(db: D1Database, memberId: number, acct: {
    name?: unknown;
    email?: unknown;
}): Promise<string | null> {
    const m: any = await db.prepare("SELECT name, kind, status FROM board_members WHERE id = ?").bind(memberId).first().catch(() => null);
    if (!m || String(m.status) !== "active" || String(m.kind) !== "client")
        return null;
    const { isReservedBoardName } = await import("./boardWorkspace");
    const first = accountDisplayName(acct.name, acct.email), alt = accountDisplayName("", acct.email);
    const cands = [first, alt, ...[2, 3, 4, 5, 6, 7, 8, 9].map((k) => `${first}${k}`)].filter((x, i, a) => a.indexOf(x) === i);
    for (const cand of cands) {
        if (cand === String(m.name))
            return null;
        if (isReservedBoardName(cand))
            continue;
        const same: any = await db.prepare("SELECT id, status FROM board_members WHERE name = ? AND id <> ?").bind(cand, memberId).first();
        if (same && String(same.status) === "active")
            continue;
        if (same)
            await db.prepare("UPDATE board_members SET name = name || '·已移除' || id WHERE id = ? AND status <> 'active'").bind(Number(same.id)).run();
        const r = await db.prepare("UPDATE board_members SET name = ? WHERE id = ? AND status = 'active'").bind(cand, memberId).run().catch(() => null);
        if (r && Number((r as any).meta?.changes || 0) === 1) {
            await (await import("./msgNames108808")).rememberOldName(db, memberId, String(m.name));
            return cand;
        }
    }
    return null;
}
export async function announceJoined(db: D1Database, memberId: number, now = Date.now()): Promise<number> {
    const m: any = await db.prepare("SELECT name FROM board_members WHERE id = ? AND status = 'active' AND kind = 'client'").bind(memberId).first().catch(() => null);
    if (!m)
        return 0;
    const gs = ((await db.prepare("SELECT gm.group_id AS gid FROM board_group_members gm JOIN board_groups g ON g.id = gm.group_id WHERE gm.member_id = ? AND g.status = 'active'").bind(memberId).all().catch(() => ({ results: [] }))) as any).results || [];
    for (const g of gs)
        await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', ?, 'system', NULL, ?, 0, ?, NULL)").bind(`c:${Number(g.gid)}`, `${String(m.name)} 加入了群聊`, now).run();
    return gs.length;
}
