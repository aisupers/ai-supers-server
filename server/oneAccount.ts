import { SignJWT, jwtVerify } from "jose";
export type Origin = "app" | "aisupers" | "web" | "staff";
export const ORIGINS: Origin[] = ["app", "aisupers", "web", "staff"];
export const isOrigin = (x: unknown): x is Origin => typeof x === "string" && (ORIGINS as string[]).includes(x);
export type SsoClient = "app" | "aisupers";
export const CLIENT_LABEL: Record<SsoClient, {
    zh: string;
    en: string;
}> = {
    app: { zh: "AI 超级 App", en: "AI Supers App" },
    aisupers: { zh: "aisupers.app 网站", en: "the aisupers.app website" },
};
const enc = (s: string) => new TextEncoder().encode(s);
const ENTRY_AUD = "dlx-entry", STATE_AUD = "site-sso-state", TICKET_AUD = "site-sso", CONSENT_AUD = "sso-consent";
export const ENTRY_COOKIE = "dlx_entry";
export const SITE_NONCE_COOKIE = "dlx_ssn";
export function cleanRef(x: unknown): string | null {
    const t = typeof x === "string" ? x.trim().slice(0, 80) : "";
    return t && /^[A-Za-z0-9_.-]+$/.test(t) ? t : null;
}
export async function signEntry(secret: string, e: {
    o: Origin;
    r?: string | null;
}): Promise<string> {
    return await new SignJWT({ o: e.o, r: cleanRef(e.r) }).setProtectedHeader({ alg: "HS256" }).setAudience(ENTRY_AUD).setIssuedAt().setExpirationTime("1h").sign(enc(secret));
}
export async function readEntry(secret: string, cookieHeader: string | null | undefined): Promise<{
    o: Origin;
    r: string | null;
} | null> {
    const m = String(cookieHeader || "").match(new RegExp(`(?:^|;\\s*)${ENTRY_COOKIE}=([^;]+)`));
    if (!m || !secret)
        return null;
    try {
        const { payload } = await jwtVerify(m[1], enc(secret), { audience: ENTRY_AUD });
        return isOrigin(payload.o) ? { o: payload.o, r: cleanRef(payload.r) } : null;
    }
    catch {
        return null;
    }
}
export function entryCookie(value: string, secure = true): string {
    return `${ENTRY_COOKIE}=${value}; Path=/; Max-Age=3600; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}
export const ENTRY_COOKIE_CLEAR = `${ENTRY_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`;
export function proxySource(headers: {
    get(k: string): string | null | undefined;
} | ((k: string) => string | undefined), boardStatsSecret: string | null | undefined): "app" | "aisupers" | null {
    const h = (k: string) => String((typeof headers === "function" ? headers(k) : headers.get(k)) || "");
    const want = String(boardStatsSecret || "");
    const got = h(""), src = h("x-board-src");
    if (!want || !got || (src !== "app" && src !== "aisupers"))
        return null;
    if (got.length !== want.length)
        return null;
    let d = 0;
    for (let i = 0; i < got.length; i++)
        d |= got.charCodeAt(i) ^ want.charCodeAt(i);
    return d === 0 ? src : null;
}
export const isAppProxy = (headers: Parameters<typeof proxySource>[0], secret: string | null | undefined) => proxySource(headers, secret) === "app";
export async function originOf(opts: {
    proxy: "app" | "aisupers" | null;
    secret: string;
    cookieHeader?: string | null;
    ref?: unknown;
}): Promise<{
    origin: Origin;
    ref: string | null;
}> {
    if (opts.proxy)
        return { origin: opts.proxy, ref: cleanRef(opts.ref) };
    const e = await readEntry(opts.secret, opts.cookieHeader);
    if (e)
        return { origin: e.o, ref: e.r ?? cleanRef(opts.ref) };
    return { origin: "web", ref: cleanRef(opts.ref) };
}
export async function recordOrigin(d1: D1Database | null | undefined, userId: number, origin: Origin, ref: string | null, now = Date.now(), webLogin = false): Promise<"inserted" | "exists" | "error"> {
    if (!d1 || !userId)
        return "error";
    try {
        const r = await d1.prepare("INSERT OR IGNORE INTO platform_user_origin (user_id, origin, ref, web_first_login_at, created_at) VALUES (?, ?, ?, ?, ?)")
            .bind(userId, origin, ref, webLogin ? now : null, now).run();
        return Number(r.meta?.changes || 0) > 0 ? "inserted" : "exists";
    }
    catch (e: any) {
        console.error("[oneAccount] recordOrigin", e?.message);
        return "error";
    }
}
export async function getOrigin(d1: D1Database | null | undefined, userId: number): Promise<{
    origin: Origin;
    ref: string | null;
    webFirstLoginAt: number | null;
} | null> {
    if (!d1 || !userId)
        return null;
    try {
        const r: any = await d1.prepare("SELECT origin, ref, web_first_login_at FROM platform_user_origin WHERE user_id = ?").bind(userId).first();
        return r && isOrigin(r.origin) ? { origin: r.origin, ref: r.ref ?? null, webFirstLoginAt: r.web_first_login_at ?? null } : null;
    }
    catch {
        return null;
    }
}
export async function markWebLogin(d1: D1Database | null | undefined, userId: number, now = Date.now()): Promise<"first" | "legacy" | "seen" | "error"> {
    if (!d1 || !userId)
        return "error";
    try {
        const u = await d1.prepare("UPDATE platform_user_origin SET web_first_login_at = ? WHERE user_id = ? AND web_first_login_at IS NULL").bind(now, userId).run();
        if (Number(u.meta?.changes || 0) > 0)
            return "first";
        const i = await d1.prepare("INSERT OR IGNORE INTO platform_user_origin (user_id, origin, ref, web_first_login_at, created_at, legacy) VALUES (?, 'web', NULL, ?, ?, 1)").bind(userId, now, now).run();
        return Number(i.meta?.changes || 0) > 0 ? "legacy" : "seen";
    }
    catch (e: any) {
        console.error("[oneAccount] markWebLogin", e?.message);
        return "error";
    }
}
export const APP_ONLY_SQL = "EXISTS (SELECT 1 FROM platform_user_origin o WHERE o.user_id = users.id AND o.origin IN ('app', 'aisupers') AND o.web_first_login_at IS NULL)";
export const NOT_CUSTOMER_SQL = "EXISTS (SELECT 1 FROM platform_user_origin o WHERE o.user_id = users.id AND o.origin <> 'web' AND o.web_first_login_at IS NULL)";
export const ORIGIN_TAG: Record<Exclude<Origin, "staff">, {
    slug: string;
    name: string;
}> = {
    app: { slug: "origin-app", name: "来自 AI 超级 App" },
    aisupers: { slug: "origin-aisupers", name: "来自 aisupers.app" },
    web: { slug: "origin-web", name: "来自 DlxAi 官网" },
};
export async function welcomeOnThisSide(userId: number, email: string, origin: Origin): Promise<void> {
    if (origin === "staff")
        return;
    try {
        const { getDb } = await import("./db");
        const db = getDb();
        if (db) {
            const { tagDefinitions } = await import("../drizzle/schema");
            const { eq } = await import("drizzle-orm");
            const t = ORIGIN_TAG[origin];
            const [ex]: any = await db.select({ id: tagDefinitions.id }).from(tagDefinitions).where(eq(tagDefinitions.slug, t.slug)).limit(1);
            if (!ex)
                await db.insert(tagDefinitions).values({ name: t.name, slug: t.slug, layer: "behavior", category: "signup-source", description: "#2921 第一次从哪个入口来（只记一次）", isAutomatic: true, createdAt: new Date() } as any).catch(() => { });
            const { addTagToUser } = await import("./tagging");
            await addTagToUser({ userId, tagSlug: t.slug, userEmail: email, source: "auto" });
        }
    }
    catch (e: any) {
        console.error("[oneAccount] 来源标签没打上（不挡登录）", e?.message);
    }
    try {
        const { autoEnrollWelcome } = await import("./welcomeEnroll");
        await autoEnrollWelcome({ userId, email });
    }
    catch (e: any) {
        console.error("[oneAccount] 欢迎序列没进（不挡登录）", e?.message);
    }
}
export async function platformAfterLogin(o: {
    d1: D1Database | null | undefined;
    userId: number;
    email: string;
    isNew: boolean;
    proxy: "app" | "aisupers" | null;
    secret: string;
    cookieHeader?: string | null;
    ref?: unknown;
    now?: number;
}): Promise<"welcomed" | "skipped" | "fallback"> {
    const now = o.now ?? Date.now();
    if (o.isNew) {
        const og = await originOf({ proxy: o.proxy, secret: o.secret, cookieHeader: o.cookieHeader, ref: o.ref });
        const rec = await recordOrigin(o.d1, o.userId, og.origin, og.ref, now, og.origin === "web");
        if (rec === "inserted" && og.origin === "web") {
            await welcomeOnThisSide(o.userId, o.email, "web");
            return "welcomed";
        }
        if (rec === "error" && og.origin === "web") {
            try {
                const { autoEnrollWelcome } = await import("./welcomeEnroll");
                await autoEnrollWelcome({ userId: o.userId, email: o.email });
            }
            catch { }
            return "fallback";
        }
        return "skipped";
    }
    if (o.proxy)
        return "skipped";
    const e = await readEntry(o.secret, o.cookieHeader);
    if (e && e.o !== "web")
        return "skipped";
    if ((await markWebLogin(o.d1, o.userId, now)) !== "first")
        return "skipped";
    const og = await getOrigin(o.d1, o.userId);
    await welcomeOnThisSide(o.userId, o.email, og?.origin || "web");
    return "welcomed";
}
export async function hasConsent(d1: D1Database | null | undefined, userId: number, client: SsoClient): Promise<boolean> {
    if (!d1)
        return false;
    try {
        return !!(await d1.prepare("SELECT 1 x FROM sso_consents WHERE user_id = ? AND client = ?").bind(userId, client).first());
    }
    catch {
        return false;
    }
}
export async function saveConsent(d1: D1Database | null | undefined, userId: number, client: SsoClient, now = Date.now()): Promise<void> {
    if (!d1)
        return;
    try {
        await d1.prepare("INSERT OR IGNORE INTO sso_consents (user_id, client, created_at) VALUES (?, ?, ?)").bind(userId, client, now).run();
    }
    catch (e: any) {
        console.error("[oneAccount] saveConsent", e?.message);
    }
}
export async function signConsent(secret: string, c: {
    uid: number;
    client: SsoClient;
    back: string;
}): Promise<string> {
    return await new SignJWT({ uid: c.uid, cl: c.client, b: c.back }).setProtectedHeader({ alg: "HS256" }).setAudience(CONSENT_AUD).setIssuedAt().setExpirationTime("5m").sign(enc(secret));
}
export async function readConsent(secret: string, token: string): Promise<{
    uid: number;
    client: SsoClient;
    back: string;
} | null> {
    try {
        const { payload } = await jwtVerify(String(token || ""), enc(secret), { audience: CONSENT_AUD });
        const cl = payload.cl === "app" || payload.cl === "aisupers" ? payload.cl : null;
        const back = typeof payload.b === "string" && /^\/api\/(board|site)-sso\/start(\?|$)/.test(payload.b) ? payload.b : "";
        return cl && back && Number(payload.uid) > 0 ? { uid: Number(payload.uid), client: cl, back } : null;
    }
    catch {
        return null;
    }
}
export async function sha256hex(s: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", enc(s));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export type SiteState = {
    tid: string;
    n: string;
    rd: string;
    r: string | null;
};
export async function signSiteState(secret: string, s: SiteState): Promise<string> {
    return await new SignJWT({ tid: s.tid, n: s.n, rd: s.rd, r: cleanRef(s.r) }).setProtectedHeader({ alg: "HS256" }).setAudience(STATE_AUD).setIssuedAt().setExpirationTime("15m").sign(enc(secret));
}
export async function readSiteState(secret: string, token: string): Promise<SiteState | null> {
    try {
        const { payload } = await jwtVerify(String(token || ""), enc(secret), { audience: STATE_AUD });
        if (typeof payload.tid !== "string" || typeof payload.n !== "string" || !/^[0-9a-f]{64}$/.test(payload.n))
            return null;
        return { tid: payload.tid, n: payload.n, rd: typeof payload.rd === "string" ? payload.rd : "/", r: cleanRef(payload.r) };
    }
    catch {
        return null;
    }
}
export type SiteTicket = {
    tid: string;
    n: string;
    rd: string;
    uid: number;
    email: string;
    name: string;
    o: Origin;
    r: string | null;
    jti: string;
};
export async function signSiteTicket(secret: string, t: Omit<SiteTicket, "jti">): Promise<{
    token: string;
    jti: string;
    exp: number;
}> {
    const jti = crypto.randomUUID(), exp = Date.now() + 120000;
    const token = await new SignJWT({ tid: t.tid, n: t.n, rd: t.rd, uid: t.uid, email: t.email, name: t.name, o: t.o, r: cleanRef(t.r) })
        .setProtectedHeader({ alg: "HS256" }).setAudience(TICKET_AUD).setJti(jti).setIssuedAt().setExpirationTime("2m").sign(enc(secret));
    return { token, jti, exp };
}
export async function readSiteTicket(secret: string, token: string): Promise<SiteTicket | null> {
    try {
        const { payload } = await jwtVerify(String(token || ""), enc(secret), { audience: TICKET_AUD });
        if (typeof payload.tid !== "string" || typeof payload.n !== "string" || !payload.jti || !(Number(payload.uid) > 0) || typeof payload.email !== "string" || !payload.email.includes("@"))
            return null;
        return { tid: payload.tid, n: payload.n, rd: typeof payload.rd === "string" ? payload.rd : "/", uid: Number(payload.uid), email: payload.email.toLowerCase(), name: String(payload.name || ""), o: isOrigin(payload.o) ? payload.o : "web", r: cleanRef(payload.r), jti: String(payload.jti) };
    }
    catch {
        return null;
    }
}
export async function issueSiteTicket(o: {
    secret: string;
    ctl: D1Database;
    t: Omit<SiteTicket, "jti">;
    now?: number;
}): Promise<string> {
    const k = await signSiteTicket(o.secret, o.t);
    await o.ctl.prepare("INSERT INTO login_links (jti, email, purpose, expires_at, created_at) VALUES (?, ?, 'site-sso', ?, ?)").bind(k.jti, o.t.email.toLowerCase(), k.exp, o.now ?? Date.now()).run();
    return k.token;
}
export async function acceptSiteTicket(o: {
    secret: string;
    ctl: D1Database | null | undefined;
    token: string;
    tid: string;
    nonce: string;
    now?: number;
}): Promise<SiteTicket | null> {
    const t = await readSiteTicket(o.secret, o.token);
    if (!t || t.tid !== o.tid || !o.ctl)
        return null;
    if (!/^[0-9a-f]{64}$/.test(o.nonce || "") || (await sha256hex(o.nonce)) !== t.n)
        return null;
    const now = o.now ?? Date.now();
    const r = await o.ctl.prepare("UPDATE login_links SET used_at = ? WHERE jti = ? AND purpose = 'site-sso' AND used_at IS NULL AND expires_at > ?").bind(now, t.jti, now).run().catch(() => null);
    return Number(r?.meta?.changes || 0) > 0 ? t : null;
}
const MEMBER_ROLES = new Set(["user", "paid_user"]);
export async function upsertSiteMember(p: {
    platformUserId: number;
    email: string;
    name: string;
    origin: Origin;
    ref: string | null;
    lang?: string | null;
    now?: number;
}): Promise<{
    ok: true;
    userId: number;
    isNew: boolean;
} | {
    ok: false;
    reason: "staff" | "banned" | "db";
}> {
    const { getDb } = await import("./db");
    const db = getDb();
    if (!db)
        return { ok: false, reason: "db" };
    const { users } = await import("../drizzle/schema");
    const { eq, sql } = await import("drizzle-orm");
    const now = p.now ?? Date.now();
    const openId = `dlxai_${p.platformUserId}`, email = p.email.toLowerCase();
    let [u]: any = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
    if (!u)
        [u] = await db.select().from(users).where(sql `lower(${users.email}) = ${email}`).limit(1);
    if (u) {
        if (u.status === "banned" || u.bannedAt || u.deletedAt)
            return { ok: false, reason: "banned" };
        const isStaff = !MEMBER_ROLES.has(String(u.role || "user")) || !!u.login2faEnabled || !!u.totpEnabled;
        if (isStaff)
            return { ok: false, reason: "staff" };
        const wasAlreadyThisIdentity = u.openId === openId;
        await db.update(users).set({ openId, loginMethod: "dlxai", emailVerified: true, lastSignedIn: new Date(now), updatedAt: new Date(now), ...(u.passwordHash ? { passwordHash: null } : {}), ...(u.name ? {} : { name: p.name || null }) } as any).where(eq(users.id, u.id));
        await stampSiteOrigin(Number(u.id), p.origin, p.ref);
        return { ok: true, userId: Number(u.id), isNew: !wasAlreadyThisIdentity };
    }
    await db.insert(users).values({ openId, email, name: p.name || null, loginMethod: "dlxai", role: "user", emailVerified: true, emailVerifiedAt: new Date(now), language: (p.lang as any) || "en", createdAt: new Date(now), updatedAt: new Date(now), lastSignedIn: new Date(now) } as any);
    const [n]: any = await db.select({ id: users.id }).from(users).where(eq(users.openId, openId)).limit(1);
    if (!n)
        return { ok: false, reason: "db" };
    await stampSiteOrigin(Number(n.id), p.origin, p.ref);
    return { ok: true, userId: Number(n.id), isNew: true };
}
export const ORIGIN_FIELD_LABEL: Record<Origin, string> = { app: "AI 超级 App", aisupers: "aisupers.app", web: "DlxAi 官网", staff: "员工" };
export const ORIGIN_FIELD = { slug: "dlxai_origin", label: "来源", description: "#2921 第一次从哪个入口来（AI 超级 App / aisupers.app / DlxAi 官网），只记一次" };
export const REF_FIELD = { slug: "dlxai_ref", label: "推广码", description: "#2921 第一次来时带的推广码（只是线索），只记一次" };
export async function stampSiteOrigin(userId: number, origin: Origin, ref: string | null): Promise<boolean> {
    try {
        const CF = await import("./customFields");
        const defs = await CF.listCustomFieldDefs();
        for (const f of [ORIGIN_FIELD, ...(ref ? [REF_FIELD] : [])]) {
            if (!defs.some((d) => d.slug === f.slug))
                await CF.upsertCustomFieldDef({ slug: f.slug, label: f.label, type: "text", description: f.description });
        }
        const cur = await CF.customFieldValuesBySlug(userId);
        if (cur[ORIGIN_FIELD.slug])
            return false;
        await CF.setCustomFieldValue({ userId, slug: ORIGIN_FIELD.slug, value: ORIGIN_FIELD_LABEL[origin] });
        if (ref && !cur[REF_FIELD.slug])
            await CF.setCustomFieldValue({ userId, slug: REF_FIELD.slug, value: ref });
        return true;
    }
    catch (e: any) {
        console.error("[oneAccount] 站内来源字段没写上（不挡登录）", e?.message);
        return false;
    }
}
