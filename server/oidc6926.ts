import { acctNormOrigin } from "./acctCenter6926";
export const OIDC_CODE_TTL_S = 60;
export const OIDC_ACCESS_TTL_S = 3600;
export const OIDC_REFRESH_TTL_S = 30 * 86400;
export const OIDC_ID_TTL_S = 600;
export const OIDC_SCOPES = ["openid", "email", "profile", "offline_access", "activate"] as const;
export const OIDC_OSS_DAILY_MAX = 500;
export type ClientKind = "first" | "oss" | "third";
export type OidcClient = {
    clientId: string;
    name: string;
    kind: ClientKind;
    redirectUris: string[];
    scopes: string[];
    origin: string;
    hasSecret: boolean;
    disabled: boolean;
};
export type OidcUser = {
    sub: string;
    openId: string;
    email: string;
    name: string;
};
const enc = new TextEncoder();
export const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function sha256b64u(s: string): Promise<string> { return b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))); }
export function randToken(bytes = 32): string { return b64u(crypto.getRandomValues(new Uint8Array(bytes))); }
function eqConst(a: string, b: string): boolean { if (a.length !== b.length)
    return false; let d = 0; for (let i = 0; i < a.length; i++)
    d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function oidcSub(email: string, salt: string): Promise<string> {
    return "u_" + (await sha256b64u(salt + "|" + String(email || "").trim().toLowerCase())).slice(0, 24);
}
export async function signJwt(privateJwk: string, payload: Record<string, unknown>): Promise<string> {
    const j = JSON.parse(privateJwk);
    const key = await crypto.subtle.importKey("jwk", { kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const head = b64u(enc.encode(JSON.stringify({ alg: "ES256", typ: "JWT", ...(j.kid ? { kid: j.kid } : {}) }))) + "." + b64u(enc.encode(JSON.stringify(payload)));
    return head + "." + b64u(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head))));
}
export async function pkceOk(verifier: string, challenge: string): Promise<boolean> {
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier || "") || !/^[A-Za-z0-9_-]{43}$/.test(challenge || ""))
        return false;
    return eqConst(await sha256b64u(verifier), challenge);
}
export function discovery(issuer: string) {
    return {
        issuer,
        authorization_endpoint: issuer + "/oauth/authorize",
        token_endpoint: issuer + "/oauth/token",
        userinfo_endpoint: issuer + "/oauth/userinfo",
        jwks_uri: issuer + "/oauth/jwks",
        registration_endpoint: issuer + "/oauth/register",
        device_authorization_endpoint: issuer + "/oauth/device_authorization",
        revocation_endpoint: issuer + "/oauth/revoke",
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token", "urn:ietf:params:oauth:grant-type:device_code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["ES256"],
        scopes_supported: [...OIDC_SCOPES],
        token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post", "none"],
        code_challenge_methods_supported: ["S256"],
        claims_supported: ["sub", "email", "email_verified", "name", "iss", "aud", "exp", "iat", "nonce", "auth_time"],
        prompt_values_supported: ["none", "consent", "login"],
    };
}
const SCHEMA = [
    "CREATE TABLE IF NOT EXISTS oidc_clients (client_id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, secret_hash TEXT, redirect_uris TEXT NOT NULL, scopes TEXT NOT NULL, origin TEXT, created_at INTEGER NOT NULL, disabled_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS idx_oidc_clients_origin ON oidc_clients(origin)",
    "CREATE INDEX IF NOT EXISTS idx_oidc_clients_kind_created ON oidc_clients(kind, created_at)",
    "CREATE TABLE IF NOT EXISTS oidc_codes (code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, sub TEXT NOT NULL, open_id TEXT NOT NULL, email TEXT NOT NULL, name TEXT, redirect_uri TEXT NOT NULL, scope TEXT NOT NULL, nonce TEXT, challenge TEXT NOT NULL, auth_time INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS idx_oidc_codes_exp ON oidc_codes(expires_at)",
    "CREATE TABLE IF NOT EXISTS oidc_grants (sub TEXT NOT NULL, client_id TEXT NOT NULL, open_id TEXT NOT NULL, scope TEXT NOT NULL, granted_at INTEGER NOT NULL, last_used_at INTEGER, revoked_at INTEGER, PRIMARY KEY (sub, client_id))",
    "CREATE INDEX IF NOT EXISTS idx_oidc_grants_open ON oidc_grants(open_id, revoked_at)",
    "CREATE TABLE IF NOT EXISTS oidc_tokens (token_hash TEXT PRIMARY KEY, kind TEXT NOT NULL, client_id TEXT NOT NULL, sub TEXT NOT NULL, open_id TEXT NOT NULL, email TEXT NOT NULL, name TEXT, scope TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS idx_oidc_tokens_grant ON oidc_tokens(sub, client_id)",
    "CREATE INDEX IF NOT EXISTS idx_oidc_tokens_exp ON oidc_tokens(expires_at)",
];
const schemaDone = new WeakSet<object>();
export async function oidcSchema(db: D1Database): Promise<void> {
    if (schemaDone.has(db))
        return;
    for (const s of SCHEMA)
        await db.prepare(s).run();
    schemaDone.add(db);
}
function rowClient(r: any): OidcClient {
    let ru: string[] = [];
    try {
        ru = JSON.parse(String(r.redirect_uris || "[]"));
    }
    catch { }
    return { clientId: String(r.client_id), name: String(r.name || ""), kind: (["first", "oss", "third"].includes(r.kind) ? r.kind : "third") as ClientKind,
        redirectUris: Array.isArray(ru) ? ru.map(String) : [], scopes: String(r.scopes || "openid").split(" ").filter(Boolean), origin: String(r.origin || ""), hasSecret: !!r.secret_hash, disabled: !!r.disabled_at };
}
export async function getClient(db: D1Database, clientId: string): Promise<OidcClient | null> {
    if (!/^[A-Za-z0-9_-]{3,64}$/.test(clientId || ""))
        return null;
    await oidcSchema(db);
    const r: any = await db.prepare("SELECT * FROM oidc_clients WHERE client_id = ?").bind(clientId).first();
    return r ? rowClient(r) : null;
}
export function redirectOk(uri: string, ownHosts: string[] = []): boolean {
    let u: URL;
    try {
        u = new URL(uri);
    }
    catch {
        return false;
    }
    if (u.protocol !== "https:" || u.hash || u.username || u.password)
        return false;
    return !!acctNormOrigin(u.origin, ownHosts);
}
export async function registerClient(db: D1Database, p: {
    name: string;
    kind: ClientKind;
    redirectUris: string[];
    scopes?: string[];
    withSecret?: boolean;
    clientId?: string;
}, now = Date.now()): Promise<{
    ok: true;
    clientId: string;
    clientSecret: string | null;
} | {
    error: "redirect" | "name" | "busy";
}> {
    await oidcSchema(db);
    let name = String(p.name || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 60);
    if (!name)
        return { error: "name" };
    if (p.kind === "oss" && /官方|dlx\s*ai|超级\s*app|ai\s*supers|aisupers/i.test(name))
        name = new URL(String(p.redirectUris[0])).hostname;
    const uris = [...new Set((p.redirectUris || []).map(String))].slice(0, 5);
    if (!uris.length || uris.some((x) => !redirectOk(x)))
        return { error: "redirect" };
    const origins = [...new Set(uris.map((x) => new URL(x).origin))];
    if (p.kind === "oss" && origins.length !== 1)
        return { error: "redirect" };
    const scopes = (p.scopes && p.scopes.length ? p.scopes : ["openid", "email", "profile"]).filter((s) => (OIDC_SCOPES as readonly string[]).includes(s));
    if (p.kind === "oss") {
        const n: any = await db.prepare("SELECT COUNT(*) n FROM oidc_clients WHERE kind = 'oss' AND created_at > ?").bind(now - 86400000).first();
        if (Number(n?.n || 0) >= OIDC_OSS_DAILY_MAX)
            return { error: "busy" };
    }
    const clientId = p.clientId && /^[A-Za-z0-9_-]{3,64}$/.test(p.clientId) ? p.clientId : (p.kind === "oss" ? "oss_" : p.kind === "first" ? "app_" : "c_") + randToken(12);
    const secret = p.withSecret === false ? null : "cs_" + randToken(32);
    await db.prepare("INSERT INTO oidc_clients (client_id, name, kind, secret_hash, redirect_uris, scopes, origin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(client_id) DO UPDATE SET name = excluded.name, kind = excluded.kind, secret_hash = excluded.secret_hash, redirect_uris = excluded.redirect_uris, scopes = excluded.scopes, origin = excluded.origin, disabled_at = NULL")
        .bind(clientId, name, p.kind, secret ? await sha256b64u(secret) : null, JSON.stringify(uris), scopes.join(" "), origins.length === 1 ? origins[0] : null, now).run();
    return { ok: true, clientId, clientSecret: secret };
}
export async function clientSecretOk(db: D1Database, clientId: string, secret: string): Promise<boolean> {
    await oidcSchema(db);
    const r: any = await db.prepare("SELECT secret_hash FROM oidc_clients WHERE client_id = ? AND disabled_at IS NULL").bind(clientId).first();
    if (!r)
        return false;
    if (!r.secret_hash)
        return true;
    return !!secret && eqConst(await sha256b64u(secret), String(r.secret_hash));
}
export type AuthReq = {
    clientId: string;
    redirectUri: string;
    scope: string;
    state: string;
    nonce: string;
    challenge: string;
    prompt: string;
};
export type AuthCheck = {
    ok: true;
    req: AuthReq;
    client: OidcClient;
} | {
    ok: false;
    error: string;
    desc: string;
    redirect: boolean;
    back?: {
        redirectUri: string;
        state: string;
    };
};
export async function checkAuthorize(db: D1Database, q: Record<string, string | undefined>): Promise<AuthCheck> {
    const client = await getClient(db, String(q.client_id || ""));
    if (!client || client.disabled)
        return { ok: false, error: "invalid_client", desc: "unknown client", redirect: false };
    const redirectUri = String(q.redirect_uri || "");
    if (!client.redirectUris.includes(redirectUri))
        return { ok: false, error: "invalid_request", desc: "redirect_uri not registered", redirect: false };
    const back = { redirectUri, state: String(q.state || "").slice(0, 512) };
    if (q.response_type !== "code")
        return { ok: false, error: "unsupported_response_type", desc: "only code", redirect: true, back };
    const want = String(q.scope || "openid").split(" ").filter(Boolean);
    if (!want.includes("openid"))
        return { ok: false, error: "invalid_scope", desc: "openid required", redirect: true, back };
    const scope = want.filter((s) => client.scopes.includes(s) || (s === "offline_access" && client.kind !== "third")).join(" ");
    const challenge = String(q.code_challenge || "");
    if (q.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(challenge))
        return { ok: false, error: "invalid_request", desc: "PKCE S256 required", redirect: true, back };
    const state = String(q.state || "").slice(0, 512), nonce = String(q.nonce || "").slice(0, 256);
    const prompt = ["none", "consent", "login"].includes(String(q.prompt || "")) ? String(q.prompt) : "";
    return { ok: true, client, req: { clientId: client.clientId, redirectUri, scope, state, nonce, challenge, prompt } };
}
export function backTo(req: {
    redirectUri: string;
    state: string;
}, issuer: string, p: Record<string, string>): string {
    const u = new URL(req.redirectUri);
    for (const [k, v] of Object.entries(p))
        u.searchParams.set(k, v);
    if (req.state)
        u.searchParams.set("state", req.state);
    u.searchParams.set("iss", issuer);
    return u.toString();
}
export async function hasGrant(db: D1Database, sub: string, clientId: string, scope: string): Promise<boolean> {
    await oidcSchema(db);
    const r: any = await db.prepare("SELECT scope FROM oidc_grants WHERE sub = ? AND client_id = ? AND revoked_at IS NULL").bind(sub, clientId).first();
    if (!r)
        return false;
    const have = new Set(String(r.scope).split(" "));
    return scope.split(" ").filter(Boolean).every((s) => have.has(s));
}
export async function approve(db: D1Database, issuer: string, who: OidcUser, req: AuthReq, now = Date.now()): Promise<string> {
    await oidcSchema(db);
    await db.prepare("INSERT INTO oidc_grants (sub, client_id, open_id, scope, granted_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(sub, client_id) DO UPDATE SET open_id = excluded.open_id, scope = excluded.scope, last_used_at = excluded.last_used_at, revoked_at = NULL, granted_at = CASE WHEN oidc_grants.revoked_at IS NULL THEN oidc_grants.granted_at ELSE excluded.granted_at END")
        .bind(who.sub, req.clientId, who.openId, req.scope, now, now).run();
    const code = "oc_" + randToken(32);
    await db.prepare("DELETE FROM oidc_codes WHERE expires_at < ?").bind(now).run();
    await db.prepare("INSERT INTO oidc_codes (code_hash, client_id, sub, open_id, email, name, redirect_uri, scope, nonce, challenge, auth_time, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(await sha256b64u(code), req.clientId, who.sub, who.openId, who.email, who.name || null, req.redirectUri, req.scope, req.nonce || null, req.challenge, Math.floor(now / 1000), now + OIDC_CODE_TTL_S * 1000).run();
    return backTo(req, issuer, { code });
}
export type TokenOut = {
    access_token: string;
    token_type: "Bearer";
    expires_in: number;
    id_token: string;
    scope: string;
    refresh_token?: string;
};
export const issueTokensFor = (...a: Parameters<typeof issueTokens>) => issueTokens(...a);
async function issueTokens(db: D1Database, priv: string, issuer: string, g: {
    clientId: string;
    sub: string;
    openId: string;
    email: string;
    name: string;
    scope: string;
    nonce?: string | null;
    authTime: number;
}, now: number): Promise<TokenOut> {
    const access = "oa_" + randToken(32);
    await db.prepare("INSERT INTO oidc_tokens (token_hash, kind, client_id, sub, open_id, email, name, scope, created_at, expires_at) VALUES (?, 'access', ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(await sha256b64u(access), g.clientId, g.sub, g.openId, g.email, g.name || null, g.scope, now, now + OIDC_ACCESS_TTL_S * 1000).run();
    let refresh: string | undefined;
    if (g.scope.split(" ").includes("offline_access")) {
        refresh = "or_" + randToken(32);
        await db.prepare("INSERT INTO oidc_tokens (token_hash, kind, client_id, sub, open_id, email, name, scope, created_at, expires_at) VALUES (?, 'refresh', ?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(await sha256b64u(refresh), g.clientId, g.sub, g.openId, g.email, g.name || null, g.scope, now, now + OIDC_REFRESH_TTL_S * 1000).run();
    }
    const s = Math.floor(now / 1000), sc = g.scope.split(" ");
    const id = await signJwt(priv, { iss: issuer, aud: g.clientId, sub: g.sub, iat: s, exp: s + OIDC_ID_TTL_S, auth_time: g.authTime,
        ...(g.nonce ? { nonce: g.nonce } : {}), ...(sc.includes("email") ? { email: g.email, email_verified: true } : {}), ...(sc.includes("profile") && g.name ? { name: g.name } : {}) });
    return { access_token: access, token_type: "Bearer", expires_in: OIDC_ACCESS_TTL_S, id_token: id, scope: g.scope, ...(refresh ? { refresh_token: refresh } : {}) };
}
export async function exchangeCode(db: D1Database, priv: string, issuer: string, p: {
    clientId: string;
    code: string;
    redirectUri: string;
    verifier: string;
}, now = Date.now()): Promise<TokenOut | {
    error: string;
}> {
    await oidcSchema(db);
    const h = await sha256b64u(String(p.code || ""));
    const r: any = await db.prepare("DELETE FROM oidc_codes WHERE code_hash = ? RETURNING *").bind(h).first();
    if (!r || Number(r.expires_at) < now)
        return { error: "invalid_grant" };
    if (r.client_id !== p.clientId || r.redirect_uri !== p.redirectUri)
        return { error: "invalid_grant" };
    if (!(await pkceOk(p.verifier, String(r.challenge))))
        return { error: "invalid_grant" };
    const g: any = await db.prepare("SELECT 1 x FROM oidc_grants WHERE sub = ? AND client_id = ? AND revoked_at IS NULL").bind(r.sub, r.client_id).first();
    if (!g)
        return { error: "invalid_grant" };
    return issueTokens(db, priv, issuer, { clientId: r.client_id, sub: r.sub, openId: r.open_id, email: r.email, name: r.name || "", scope: r.scope, nonce: r.nonce, authTime: Number(r.auth_time) }, now);
}
export async function refreshTokens(db: D1Database, priv: string, issuer: string, p: {
    clientId: string;
    refreshToken: string;
}, now = Date.now()): Promise<TokenOut | {
    error: string;
}> {
    await oidcSchema(db);
    const h = await sha256b64u(String(p.refreshToken || ""));
    const r: any = await db.prepare("UPDATE oidc_tokens SET revoked_at = ? WHERE token_hash = ? AND kind = 'refresh' AND revoked_at IS NULL AND expires_at > ? RETURNING *").bind(now, h, now).first();
    if (!r || r.client_id !== p.clientId)
        return { error: "invalid_grant" };
    const g: any = await db.prepare("SELECT 1 x FROM oidc_grants WHERE sub = ? AND client_id = ? AND revoked_at IS NULL").bind(r.sub, r.client_id).first();
    if (!g)
        return { error: "invalid_grant" };
    return issueTokens(db, priv, issuer, { clientId: r.client_id, sub: r.sub, openId: r.open_id, email: r.email, name: r.name || "", scope: r.scope, authTime: Math.floor(Number(r.created_at) / 1000) }, now);
}
export async function userinfo(db: D1Database, accessToken: string, now = Date.now()): Promise<Record<string, unknown> | null> {
    await oidcSchema(db);
    const r: any = await db.prepare("SELECT t.sub, t.email, t.name, t.scope FROM oidc_tokens t JOIN oidc_grants g ON g.sub = t.sub AND g.client_id = t.client_id AND g.revoked_at IS NULL WHERE t.token_hash = ? AND t.kind = 'access' AND t.revoked_at IS NULL AND t.expires_at > ?")
        .bind(await sha256b64u(String(accessToken || "")), now).first();
    if (!r)
        return null;
    const sc = String(r.scope).split(" ");
    return { sub: r.sub, ...(sc.includes("email") ? { email: r.email, email_verified: true } : {}), ...(sc.includes("profile") && r.name ? { name: r.name } : {}) };
}
export async function revokeToken(db: D1Database, clientId: string, token: string, now = Date.now()): Promise<void> {
    await oidcSchema(db);
    await db.prepare("UPDATE oidc_tokens SET revoked_at = ? WHERE token_hash = ? AND client_id = ? AND revoked_at IS NULL").bind(now, await sha256b64u(String(token || "")), clientId).run();
}
export async function myGrants(db: D1Database, openId: string): Promise<Array<{
    clientId: string;
    name: string;
    kind: ClientKind;
    origin: string;
    scope: string;
    grantedAt: number;
    lastUsedAt: number | null;
}>> {
    await oidcSchema(db);
    const rs = ((await db.prepare("SELECT g.client_id, g.scope, g.granted_at, g.last_used_at, c.name, c.kind, c.origin FROM oidc_grants g JOIN oidc_clients c ON c.client_id = g.client_id WHERE g.open_id = ? AND g.revoked_at IS NULL AND c.disabled_at IS NULL ORDER BY COALESCE(g.last_used_at, g.granted_at) DESC LIMIT 100").bind(openId).all()).results || []) as any[];
    return rs.map((r) => ({ clientId: String(r.client_id), name: String(r.name || ""), kind: r.kind, origin: String(r.origin || ""), scope: String(r.scope), grantedAt: Number(r.granted_at), lastUsedAt: r.last_used_at == null ? null : Number(r.last_used_at) }));
}
export async function revokeGrant(db: D1Database, openId: string, clientId: string, now = Date.now()): Promise<boolean> {
    await oidcSchema(db);
    const g: any = await db.prepare("UPDATE oidc_grants SET revoked_at = ? WHERE open_id = ? AND client_id = ? AND revoked_at IS NULL RETURNING sub").bind(now, openId, clientId).first();
    if (!g)
        return false;
    await db.prepare("UPDATE oidc_tokens SET revoked_at = ? WHERE sub = ? AND client_id = ? AND revoked_at IS NULL").bind(now, g.sub, clientId).run();
    return true;
}
export const DEVICE_TTL_S = 300;
export const DEVICE_INTERVAL_S = 5;
export const DEVICE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
const DEV_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS oidc_device (device_hash TEXT PRIMARY KEY, user_code TEXT NOT NULL UNIQUE, client_id TEXT NOT NULL, scope TEXT NOT NULL, purpose TEXT NOT NULL DEFAULT 'bind', status TEXT NOT NULL, sub TEXT, open_id TEXT, email TEXT, name TEXT, polled_at INTEGER, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS idx_oidc_device_exp ON oidc_device(expires_at)",
];
const devDone = new WeakSet<object>();
async function devSchema(db: D1Database) { await oidcSchema(db); if (devDone.has(db))
    return; for (const s of DEV_SCHEMA)
    await db.prepare(s).run(); devDone.add(db); }
export function newUserCode(): string {
    let out = "";
    while (out.length < 8) {
        const b = crypto.getRandomValues(new Uint8Array(1))[0];
        if (b < 250)
            out += String(b % 10);
    }
    return out;
}
export const normUserCode = (v: unknown) => String(v ?? "").replace(/[^0-9]/g, "");
export type DevicePurpose = "bind" | "join";
export async function deviceStart(db: D1Database, issuer: string, clientId: string, scopeIn: string, now = Date.now(), purposeIn: unknown = "bind"): Promise<{
    device_code: string;
    user_code: string;
    verification_uri: string;
    verification_uri_complete: string;
    expires_in: number;
    interval: number;
} | {
    error: string;
}> {
    await devSchema(db);
    const c = await getClient(db, clientId);
    if (!c || c.disabled)
        return { error: "invalid_client" };
    if (c.kind !== "oss")
        return { error: "unauthorized_client" };
    const want = String(scopeIn || "openid email profile").split(" ").filter(Boolean);
    if (!want.includes("openid"))
        return { error: "invalid_scope" };
    const scope = want.filter((s) => c.scopes.includes(s) && s !== "activate").join(" ");
    await db.prepare("DELETE FROM oidc_device WHERE expires_at < ?").bind(now).run();
    const device = "od_" + randToken(32);
    let user = "";
    for (let i = 0; i < 5 && !user; i++) {
        const u = newUserCode();
        const r = await db.prepare("INSERT OR IGNORE INTO oidc_device (device_hash, user_code, client_id, scope, purpose, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)")
            .bind(await sha256b64u(device), u, clientId, scope, purposeIn === "join" ? "join" : "bind", now, now + DEVICE_TTL_S * 1000).run();
        if (Number(r.meta?.changes || 0) > 0)
            user = u;
    }
    if (!user)
        return { error: "temporarily_unavailable" };
    const vu = issuer + "/board#dev=";
    return { device_code: device, user_code: user, verification_uri: issuer + "/board", verification_uri_complete: vu + user, expires_in: DEVICE_TTL_S, interval: DEVICE_INTERVAL_S };
}
export async function devicePeek(db: D1Database, userCode: string, now = Date.now()): Promise<{
    client: OidcClient;
    scope: string;
    purpose: DevicePurpose;
} | null> {
    await devSchema(db);
    const u = normUserCode(userCode);
    if (u.length !== 8)
        return null;
    const r: any = await db.prepare("SELECT client_id, scope, purpose FROM oidc_device WHERE user_code = ? AND status = 'pending' AND expires_at > ?").bind(u, now).first();
    if (!r)
        return null;
    const c = await getClient(db, String(r.client_id));
    return c && !c.disabled ? { client: c, scope: String(r.scope), purpose: r.purpose === "join" ? "join" : "bind" } : null;
}
export async function deviceDecide(db: D1Database, who: OidcUser, userCode: string, allow: boolean, now = Date.now()): Promise<boolean> {
    await devSchema(db);
    const u = normUserCode(userCode);
    const r: any = await db.prepare("UPDATE oidc_device SET status = ?, sub = ?, open_id = ?, email = ?, name = ? WHERE user_code = ? AND status = 'pending' AND expires_at > ? RETURNING client_id, scope")
        .bind(allow ? "approved" : "denied", who.sub, who.openId, who.email, who.name || null, u, now).first();
    if (!r)
        return false;
    if (allow)
        await db.prepare("INSERT INTO oidc_grants (sub, client_id, open_id, scope, granted_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(sub, client_id) DO UPDATE SET open_id = excluded.open_id, scope = excluded.scope, last_used_at = excluded.last_used_at, revoked_at = NULL")
            .bind(who.sub, String(r.client_id), who.openId, String(r.scope), now, now).run();
    return true;
}
export async function devicePoll(db: D1Database, priv: string, issuer: string, clientId: string, deviceCode: string, now = Date.now()): Promise<TokenOut | {
    error: string;
}> {
    await devSchema(db);
    const h = await sha256b64u(String(deviceCode || ""));
    const r: any = await db.prepare("SELECT * FROM oidc_device WHERE device_hash = ?").bind(h).first();
    if (!r || r.client_id !== clientId)
        return { error: "invalid_grant" };
    if (Number(r.expires_at) < now) {
        await db.prepare("DELETE FROM oidc_device WHERE device_hash = ?").bind(h).run();
        return { error: "expired_token" };
    }
    if (r.status === "denied") {
        await db.prepare("DELETE FROM oidc_device WHERE device_hash = ?").bind(h).run();
        return { error: "access_denied" };
    }
    if (r.status === "pending") {
        const slow = r.polled_at != null && now - Number(r.polled_at) < (DEVICE_INTERVAL_S - 1) * 1000;
        await db.prepare("UPDATE oidc_device SET polled_at = ? WHERE device_hash = ?").bind(now, h).run();
        return { error: slow ? "slow_down" : "authorization_pending" };
    }
    const took: any = await db.prepare("DELETE FROM oidc_device WHERE device_hash = ? AND status = 'approved' RETURNING *").bind(h).first();
    if (!took)
        return { error: "invalid_grant" };
    const g: any = await db.prepare("SELECT 1 x FROM oidc_grants WHERE sub = ? AND client_id = ? AND revoked_at IS NULL").bind(took.sub, clientId).first();
    if (!g)
        return { error: "access_denied" };
    return issueTokensFor(db, priv, issuer, { clientId, sub: took.sub, openId: took.open_id, email: took.email, name: took.name || "", scope: took.scope, nonce: null, authTime: Math.floor(now / 1000) }, now);
}
