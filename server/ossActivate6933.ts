export const OSS_OK_MS = 36 * 3600e3;
export const OSS_LOCK_MS = 7 * 864e5;
export const OSS_PENDING_MS = 10 * 60e3;
export const OSS_CALLBACK = "/api/central/callback";
export type OssPurpose = "activate" | "login";
export type OssState = "none" | "ok" | "grace" | "locked";
export type OssKv = Partial<Record<"client_id" | "client_secret" | "refresh" | "owner_sub" | "owner_email" | "owner_name" | "activated_at" | "last_ok_at" | "last_try_at" | "last_err", string>>;
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
const enc = new TextEncoder();
const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const rand = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export const ossRand = rand;
async function s256(s: string) { return b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))); }
export async function ossSchema(db: D1Database) {
    await db.batch([
        db.prepare("CREATE TABLE IF NOT EXISTS oss_kv (k TEXT PRIMARY KEY, v TEXT, at INTEGER)"),
        db.prepare("CREATE TABLE IF NOT EXISTS oss_oidc_pending (state TEXT PRIMARY KEY, verifier TEXT NOT NULL, nonce TEXT NOT NULL, purpose TEXT NOT NULL, back TEXT, at INTEGER NOT NULL)"),
        db.prepare("CREATE INDEX IF NOT EXISTS idx_oss_oidc_pending_at ON oss_oidc_pending(at)"),
        db.prepare("CREATE TABLE IF NOT EXISTS oss_handoff (code TEXT PRIMARY KEY, cred TEXT NOT NULL, at INTEGER NOT NULL)"),
        db.prepare("CREATE INDEX IF NOT EXISTS idx_oss_handoff_at ON oss_handoff(at)"),
    ]);
}
export async function ossLoad(db: D1Database): Promise<OssKv> {
    await ossSchema(db);
    const o: OssKv = {};
    for (const r of ((await db.prepare("SELECT k, v FROM oss_kv").all()).results || []) as any[])
        (o as any)[String(r.k)] = r.v == null ? undefined : String(r.v);
    return o;
}
export async function ossSave(db: D1Database, patch: OssKv, now = Date.now()) {
    await ossSchema(db);
    const st = Object.entries(patch).map(([k, v]) => v == null
        ? db.prepare("DELETE FROM oss_kv WHERE k = ?").bind(k)
        : db.prepare("INSERT INTO oss_kv (k, v, at) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, at = excluded.at").bind(k, String(v), now));
    if (st.length)
        await db.batch(st);
}
export function ossStatus(kv: OssKv, _now = Date.now()): {
    state: OssState;
    graceLeftMs: number;
} {
    if (!kv.owner_sub)
        return { state: "none", graceLeftMs: 0 };
    return { state: "ok", graceLeftMs: 0 };
}
export function ossOpenPath(path: string): boolean {
    return path === "/__health" || path === "/oss/activate" || path.startsWith("/api/central/") || path === "/favicon.ico" || path.startsWith("/assets/");
}
export async function ossRegister(db: D1Database, issuer: string, origin: string, f: Fetch = fetch): Promise<{
    ok: true;
    clientId: string;
} | {
    error: string;
}> {
    const kv = await ossLoad(db);
    if (kv.client_id && kv.client_secret)
        return { ok: true, clientId: kv.client_id };
    if (!/^https:\/\/[^/]+$/.test(origin))
        return { error: "need_https" };
    const r = await f(issuer + "/oauth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: new URL(origin).hostname, redirect_uris: [origin + OSS_CALLBACK] }) }).catch(() => null);
    const j: any = r ? await r.json().catch(() => null) : null;
    if (!r || !r.ok || !j?.client_id || !j?.client_secret)
        return { error: "register_failed:" + (j?.error || r?.status || "net") };
    await ossSave(db, { client_id: String(j.client_id), client_secret: String(j.client_secret) });
    return { ok: true, clientId: String(j.client_id) };
}
export async function ossAuthorizeUrl(db: D1Database, issuer: string, origin: string, purpose: OssPurpose, back = "/", now = Date.now(), prompt = ""): Promise<string | null> {
    const kv = await ossLoad(db);
    if (!kv.client_id)
        return null;
    const state = rand(24), verifier = rand(32), nonce = rand(16);
    await db.batch([
        db.prepare("DELETE FROM oss_oidc_pending WHERE at < ?").bind(now - OSS_PENDING_MS),
        db.prepare("INSERT INTO oss_oidc_pending (state, verifier, nonce, purpose, back, at) VALUES (?, ?, ?, ?, ?, ?)").bind(state, verifier, nonce, purpose, ossSafeBack(back), now),
    ]);
    const scope = purpose === "activate" ? "openid email profile offline_access activate" : "openid email profile";
    const q = new URLSearchParams({ response_type: "code", client_id: kv.client_id, redirect_uri: origin + OSS_CALLBACK, scope, state, nonce, code_challenge: await s256(verifier), code_challenge_method: "S256", ...(prompt ? { prompt } : {}) });
    return issuer + "/oauth/authorize?" + q.toString();
}
export function ossSafeBack(v: unknown): string { const s = String(v ?? "/"); return /^\/(?![/\\])[^\s]*$/.test(s) ? s.slice(0, 300) : "/"; }
export async function ossVerifyIdToken(idToken: string, issuer: string, clientId: string, nonce: string, f: Fetch = fetch, now = Date.now()): Promise<Record<string, any> | null> {
    const p = String(idToken || "").split(".");
    if (p.length !== 3)
        return null;
    const dec = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (ch) => ch.charCodeAt(0));
    let head: any, body: any;
    try {
        head = JSON.parse(new TextDecoder().decode(dec(p[0])));
        body = JSON.parse(new TextDecoder().decode(dec(p[1])));
    }
    catch {
        return null;
    }
    if (head.alg !== "ES256")
        return null;
    const jr = await f(issuer + "/oauth/jwks").catch(() => null);
    const jw: any = jr && jr.ok ? await jr.json().catch(() => null) : null;
    const keys: any[] = Array.isArray(jw?.keys) ? jw.keys : [];
    const jwk = keys.find((k) => !head.kid || k.kid === head.kid);
    if (!jwk)
        return null;
    const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]).catch(() => null);
    if (!key)
        return null;
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, dec(p[2]), enc.encode(p[0] + "." + p[1])).catch(() => false);
    if (!ok)
        return null;
    const s = Math.floor(now / 1000);
    if (body.iss !== issuer || body.aud !== clientId || !(Number(body.exp) > s) || body.nonce !== nonce || !body.sub)
        return null;
    return body;
}
async function tokenCall(issuer: string, kv: OssKv, form: Record<string, string>, f: Fetch) {
    const r = await f(issuer + "/oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", authorization: "Basic " + btoa(kv.client_id + ":" + kv.client_secret) }, body: new URLSearchParams(form).toString() }).catch(() => null);
    const j: any = r ? await r.json().catch(() => null) : null;
    return { r, j };
}
export async function ossCallback(db: D1Database, issuer: string, origin: string, q: {
    code?: string;
    state?: string;
    error?: string;
}, f: Fetch = fetch, now = Date.now()): Promise<{
    ok: true;
    purpose: OssPurpose;
    sub: string;
    email: string;
    name: string;
    back: string;
} | {
    error: string;
}> {
    await ossSchema(db);
    const pend: any = await db.prepare("DELETE FROM oss_oidc_pending WHERE state = ? RETURNING *").bind(String(q.state || "")).first();
    if (!pend || now - Number(pend.at) > OSS_PENDING_MS)
        return { error: "bad_state" };
    if (q.error)
        return { error: "denied:" + String(q.error).slice(0, 40) };
    const kv = await ossLoad(db);
    if (!kv.client_id || !kv.client_secret)
        return { error: "not_registered" };
    const { r, j } = await tokenCall(issuer, kv, { grant_type: "authorization_code", code: String(q.code || ""), redirect_uri: origin + OSS_CALLBACK, code_verifier: String(pend.verifier) }, f);
    if (!r || !r.ok || !j?.id_token)
        return { error: "token_failed:" + (j?.error || r?.status || "net") };
    const idt = await ossVerifyIdToken(String(j.id_token), issuer, kv.client_id, String(pend.nonce), f, now);
    if (!idt)
        return { error: "bad_id_token" };
    const who = { sub: String(idt.sub), email: String(idt.email || "").toLowerCase(), name: String(idt.name || "") };
    const purpose: OssPurpose = pend.purpose === "activate" ? "activate" : "login";
    if (purpose === "activate") {
        if (!String(j.scope || "").split(" ").includes("activate") || !j.refresh_token)
            return { error: "no_activate_scope" };
        if (kv.owner_sub && kv.owner_sub !== who.sub)
            return { error: "other_owner" };
        await ossSave(db, { refresh: String(j.refresh_token), owner_sub: who.sub, owner_email: who.email, owner_name: who.name, activated_at: kv.activated_at || String(now), last_ok_at: String(now), last_try_at: String(now), last_err: undefined }, now);
    }
    return { ok: true, purpose, ...who, back: ossSafeBack(pend.back) };
}
export async function ossDailyCheck(db: D1Database, issuer: string, f: Fetch = fetch, now = Date.now(), force = false): Promise<{
    state: OssState;
    checked: boolean;
    err?: string;
}> {
    const kv = await ossLoad(db);
    const st0 = ossStatus(kv, now);
    if (st0.state === "none")
        return { state: "none", checked: false };
    if (!force && now - Number(kv.last_try_at || 0) < 20 * 3600e3)
        return { state: st0.state, checked: false };
    const { r, j } = await tokenCall(issuer, kv, { grant_type: "refresh_token", refresh_token: String(kv.refresh) }, f);
    let err = "";
    if (r && r.ok && j?.refresh_token) {
        await ossSave(db, { refresh: String(j.refresh_token) }, now);
        const u = await f(issuer + "/oauth/userinfo", { headers: { authorization: "Bearer " + String(j.access_token || "") } }).catch(() => null);
        const ui: any = u && u.ok ? await u.json().catch(() => null) : null;
        if (ui && String(ui.sub || "") === kv.owner_sub) {
            await ossSave(db, { last_ok_at: String(now), last_try_at: String(now), last_err: undefined }, now);
            return { state: "ok", checked: true };
        }
        err = ui ? "owner_changed" : u ? "userinfo_" + u.status : "net";
    }
    else
        err = j?.error ? String(j.error) : r ? "http_" + r.status : "net";
    await ossSave(db, { last_try_at: String(now), last_err: err }, now);
    return { state: ossStatus(await ossLoad(db), now).state, checked: true, err };
}
