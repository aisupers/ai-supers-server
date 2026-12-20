type Db = D1Database;
export type PushEnv = {
    BOARD_PUSH?: string;
    APNS_KEY_P8?: string;
    APNS_KEY_ID?: string;
    APNS_TEAM_ID?: string;
};
export const PUSH_BUNDLES = ["ai.dlxai.team", "ai.dlxai.team.beta"] as const;
export const PUSH_OFFLINE_MS = 2 * 60000;
export const PUSH_VIEW_MS = 30000;
const TOKEN_RE = /^[0-9a-f]{64,200}$/;
const tableReady = new WeakSet<object>();
export async function ensurePushTable(db: Db): Promise<void> {
    if (tableReady.has(db))
        return;
    await db.prepare("CREATE TABLE IF NOT EXISTS board_push_tokens (token TEXT PRIMARY KEY, member_id INTEGER NOT NULL, session_id INTEGER, bundle TEXT NOT NULL DEFAULT 'ai.dlxai.team', env TEXT NOT NULL DEFAULT 'prod', lang TEXT NOT NULL DEFAULT 'zh', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)").run();
    await db.prepare("ALTER TABLE board_push_tokens ADD COLUMN session_id INTEGER").run().catch(() => { });
    await db.prepare("CREATE INDEX IF NOT EXISTS idx_board_push_tokens_member ON board_push_tokens (member_id)").run();
    await db.prepare("CREATE TABLE IF NOT EXISTS board_push_view (session_id INTEGER PRIMARY KEY, ch TEXT NOT NULL, at INTEGER NOT NULL)").run();
    tableReady.add(db);
}
export async function registerPushToken(db: Db, memberId: number, b: {
    token?: unknown;
    bundle?: unknown;
    env?: unknown;
    lang?: unknown;
}, now = Date.now(), sessionId: number | null = null): Promise<{
    ok: boolean;
    error?: string;
}> {
    const token = String(b.token || "").toLowerCase();
    if (!TOKEN_RE.test(token))
        return { ok: false, error: "token 格式不对" };
    const bundle = (PUSH_BUNDLES as readonly string[]).includes(String(b.bundle)) ? String(b.bundle) : PUSH_BUNDLES[0];
    const env = b.env === "dev" ? "dev" : "prod";
    const lg = String(b.lang || "").toLowerCase();
    const lang = /^zh-(hant|tw|hk|mo)/.test(lg) ? "zh-hant" : lg.startsWith("zh") ? "zh" : "en";
    await ensurePushTable(db);
    await db.prepare("INSERT INTO board_push_tokens (token, member_id, session_id, bundle, env, lang, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(token) DO UPDATE SET member_id = excluded.member_id, session_id = excluded.session_id, bundle = excluded.bundle, env = excluded.env, lang = excluded.lang, updated_at = excluded.updated_at")
        .bind(token, memberId, sessionId, bundle, env, lang, now, now).run();
    return { ok: true };
}
export async function removePushToken(db: Db, memberId: number, token: unknown): Promise<number> {
    await ensurePushTable(db);
    const r = await db.prepare("DELETE FROM board_push_tokens WHERE member_id = ? AND token = ?").bind(memberId, String(token || "").toLowerCase()).run();
    return Number(r.meta?.changes || 0);
}
export async function pushRecipients(db: Db, channel: string, senderId: number | null): Promise<{
    ids: number[];
    group?: string;
}> {
    let ids: number[] = [], group: string | undefined;
    let m: RegExpExecArray | null;
    if ((m = /^(?:x|m):(\d+):(\d+)$/.exec(channel)))
        ids = [Number(m[1]), Number(m[2])];
    else if ((m = /^b:(\d+)$/.exec(channel))) {
        const n = Number(m[1]);
        const boss = await db.prepare("SELECT id FROM board_members WHERE kind = 'boss' AND status = 'active'").all().catch(() => ({ results: [] as any[] }));
        ids = [n, ...((boss.results || []) as any[]).map((r) => Number(r.id))];
    }
    else if ((m = /^c:(\d+)$/.exec(channel))) {
        const gid = Number(m[1]);
        const g: any = await db.prepare("SELECT name FROM board_groups WHERE id = ? AND status = 'active'").bind(gid).first().catch(() => null);
        if (!g)
            return { ids: [] };
        group = String(g.name || "");
        const r = await db.prepare("SELECT member_id FROM board_group_members WHERE group_id = ? AND COALESCE(muted, 0) = 0").bind(gid).all();
        ids = ((r.results || []) as any[]).map((x) => Number(x.member_id));
    }
    return { ids: [...new Set(ids)].filter((x) => x > 0 && x !== senderId), group };
}
export function pushText(lang: string, sender: string, group?: string): {
    title: string;
    body: string;
} {
    const clean = (s: string, n: number) => String(s || "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").trim().slice(0, n);
    const who = clean(sender, 40) || (lang === "en" ? "Someone" : "有人");
    const body = lang === "en" ? `${who}: sent a new message` : lang === "zh-hant" ? `${who}：發來一條新訊息` : `${who}：发来一条新消息`;
    return { title: group != null ? clean(group, 40) || who : who, body };
}
let jwtCache: {
    jwt: string;
    at: number;
    kid: string;
} | null = null;
const b64u = (b: ArrayBuffer | Uint8Array | string) => {
    const bytes = typeof b === "string" ? new TextEncoder().encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b);
    let s = "";
    for (const x of bytes)
        s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export async function apnsJwt(env: PushEnv, now = Date.now()): Promise<string> {
    const kid = String(env.APNS_KEY_ID || "");
    if (jwtCache && jwtCache.kid === kid && now - jwtCache.at < 50 * 60000)
        return jwtCache.jwt;
    const pem = String(env.APNS_KEY_P8 || "").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const head = b64u(JSON.stringify({ alg: "ES256", kid })), claims = b64u(JSON.stringify({ iss: String(env.APNS_TEAM_ID || ""), iat: Math.floor(now / 1000) }));
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head + "." + claims));
    const jwt = head + "." + claims + "." + b64u(sig);
    jwtCache = { jwt, at: now, kid };
    return jwt;
}
export const pushEnabled = (env: PushEnv) => env.BOARD_PUSH === "1" && !!env.APNS_KEY_P8 && !!env.APNS_KEY_ID && !!env.APNS_TEAM_ID;
export function pushHints4189(content: unknown): PushHints {
    const text = String(content || "").slice(0, 20000);
    const q = /^↩\s*(?:回复\s*)?#(\d+)/.exec(text);
    return { mentions: [...new Set([...text.matchAll(/@([^\s@，,。:：]{1,40})/g)].map((m) => m[1]))].slice(0, 50), atAll: /@所有人|@all\b/i.test(text), quoteId: q ? Number(q[1]) : 0 };
}
export type PushHints = {
    mentions: string[];
    atAll: boolean;
    quoteId: number;
};
export async function pushAllowed4189(db: Db, ids: number[], msg: {
    channel: string;
    hints?: PushHints;
}, now = Date.now()): Promise<number[]> {
    if (!ids.length)
        return ids;
    try {
        const { notifyDecision4189 } = await import("./boardNotify4189");
        const ph = ids.map(() => "?").join(",");
        const rows = ((await db.prepare(`SELECT m.id, m.name, p.prefs FROM board_members m LEFT JOIN board_prefs p ON p.member_id = m.id WHERE m.id IN (${ph})`).bind(...ids).all()).results || []) as any[];
        const h = msg.hints || { mentions: [], atAll: false, quoteId: 0 };
        const quotedBy = h.quoteId ? Number(((await db.prepare("SELECT member_id FROM board_messages WHERE id = ?").bind(h.quoteId).first()) as any)?.member_id || 0) : 0;
        const dm = /^(?:x|m|b):/.test(msg.channel);
        const all = !!h.atAll;
        return ids.filter((id) => {
            const r = rows.find((x) => Number(x.id) === id);
            if (!r)
                return true;
            let prefs: any = null;
            try {
                prefs = r.prefs ? JSON.parse(String(r.prefs)) : null;
            }
            catch {
                prefs = null;
            }
            const name = String(r.name || "");
            const mentionsMe = all || (!!name && h.mentions.some((x) => x === name || x.startsWith(name)));
            return notifyDecision4189(prefs, { channel: msg.channel, mentionsMe, replyToMe: quotedBy === id, dm }, now, "phone") === "alert";
        });
    }
    catch {
        return ids;
    }
}
export async function pushForMessage(env: PushEnv, db: Db, msg: {
    channel: string;
    senderId: number | null;
    senderName: string;
}, now = Date.now(), fetchImpl: typeof fetch = fetch, hints?: PushHints): Promise<number> {
    if (!pushEnabled(env))
        return 0;
    const { ids: all0, group } = await pushRecipients(db, msg.channel, msg.senderId);
    const ids = await pushAllowed4189(db, all0, { channel: msg.channel, hints }, now);
    if (!ids.length)
        return 0;
    await ensurePushTable(db);
    const ph = ids.map(() => "?").join(",");
    const all = ((await db.prepare(`SELECT t.token, t.bundle, t.env, t.lang, (s.id IS NOT NULL) AS live FROM board_push_tokens t JOIN board_members m ON m.id = t.member_id LEFT JOIN board_sessions s ON s.id = t.session_id AND s.member_id = t.member_id AND s.revoked_at IS NULL WHERE t.member_id IN (${ph}) AND m.status = 'active' AND NOT EXISTS (SELECT 1 FROM board_push_view v WHERE v.session_id = t.session_id AND v.ch = ? AND v.at >= ?) LIMIT 50`)
        .bind(...ids, msg.channel, now - PUSH_VIEW_MS).all()).results || []) as Array<{
        token: string;
        bundle: string;
        env: string;
        lang: string;
        live: number;
    }>;
    for (const t of all)
        if (!Number(t.live))
            await db.prepare("DELETE FROM board_push_tokens WHERE token = ?").bind(t.token).run();
    const rows = all.filter((t) => Number(t.live));
    if (!rows.length)
        return 0;
    let sent = 0;
    for (const t of rows) {
        const { title, body } = pushText(t.lang, msg.senderName, group);
        const res = await apnsSend(env, t, { title, body, ch: msg.channel, collapse: msg.channel }, now, fetchImpl);
        if (res === "ok")
            sent++;
        else if (res === "gone")
            await db.prepare("DELETE FROM board_push_tokens WHERE token = ?").bind(t.token).run();
    }
    return sent;
}
const VIEW_CH_RE = /^[a-z]:[\w:.-]{1,60}$/;
let viewSeen = new WeakMap<object, Map<number, {
    ch: string;
    at: number;
}>>();
export async function setPushView(db: Db, sessionId: number, ch: string, now = Date.now()): Promise<{
    ok: boolean;
    error?: string;
}> {
    if (!Number.isInteger(sessionId) || sessionId <= 0)
        return { ok: false, error: "只认 App 里的登录" };
    const c = String(ch || "");
    if (c && !VIEW_CH_RE.test(c))
        return { ok: false, error: "窗口不对" };
    let seen = viewSeen.get(db as object);
    if (!seen) {
        seen = new Map();
        viewSeen.set(db as object, seen);
    }
    const last = seen.get(sessionId);
    if (last && last.ch === c && now - last.at < 10000)
        return { ok: true };
    await ensurePushTable(db);
    if (c)
        await db.prepare("INSERT INTO board_push_view (session_id, ch, at) VALUES (?, ?, ?) ON CONFLICT(session_id) DO UPDATE SET ch = excluded.ch, at = excluded.at").bind(sessionId, c, now).run();
    else
        await db.prepare("DELETE FROM board_push_view WHERE session_id = ?").bind(sessionId).run();
    if (seen.size > 5000)
        seen.clear();
    seen.set(sessionId, { ch: c, at: now });
    return { ok: true };
}
export const _resetViewSeen = () => { viewSeen = new WeakMap(); };
export async function apnsSend(env: PushEnv, t: {
    token: string;
    bundle: string;
    env: string;
}, m: {
    title: string;
    body: string;
    ch: string;
    collapse: string;
}, now = Date.now(), fetchImpl: typeof fetch = fetch): Promise<"ok" | "gone" | "err"> {
    const host = t.env === "dev" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
    try {
        const r = await fetchImpl(`${host}/3/device/${t.token}`, {
            method: "POST",
            headers: { authorization: "bearer " + await apnsJwt(env, now), "apns-topic": t.bundle, "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": m.collapse.slice(0, 64) },
            body: JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: "default", "thread-id": m.ch.slice(0, 64) }, ch: m.ch }),
        });
        if (r.status === 200)
            return "ok";
        const reason = String(((await r.json().catch(() => ({}))) as any).reason || "");
        if (r.status === 410 || reason === "BadDeviceToken" || reason === "Unregistered" || reason === "DeviceTokenNotForTopic")
            return "gone";
        console.warn("[push] APNs", r.status, reason);
    }
    catch (e: any) {
        console.warn("[push] APNs 发送出错", e?.message || e);
    }
    return "err";
}
