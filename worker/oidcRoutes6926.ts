import type { Hono } from "hono";
import { msg } from "../server/messages";
type Guard = (c: any) => Promise<{
    ok: boolean;
    controlDb?: D1Database;
    ws?: number | null;
    home?: D1Database;
}>;
type Auth = (c: any, g: any, body?: any) => Promise<any>;
const NS = { "Cache-Control": "no-store", Pragma: "no-cache" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
export function registerOidcRoutes(app: Hono<any>, guard: Guard, auth: Auth) {
    const issuer = (c: any) => String(c.req.header("host") || "").toLowerCase() === "" ? "" : String((c.env as any).OIDC_ISSUER || "https://ai.aisupers.app").replace(/\/+$/, "");
    const O = () => import("../server/oidc6926");
    const ready = (env: any) => !!(env.ACCT_CENTER_PRIVATE_JWK && env.OIDC_SUB_SALT);
    const oauthErr = (c: any, error: string, status = 400, desc = "") => c.json({ error, ...(desc ? { error_description: desc } : {}) }, status, { ...NS, ...CORS });
    app.get("/.well-known/openid-configuration", async (c) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        return c.json((await O()).discovery(issuer(c)), 200, { "Cache-Control": "public, max-age=3600", ...CORS });
    });
    app.get("/oauth/jwks", async (c) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        const keys = (await import("../server/acctCenter6926")).acctPublicJwks(String((c.env as any).ACCT_CENTER_PUBLIC_JWK || ""));
        return c.json({ keys }, 200, { "Cache-Control": "public, max-age=3600", ...CORS });
    });
    for (const p of ["/oauth/token", "/oauth/userinfo", "/oauth/register", "/oauth/revoke", "/oauth/device_authorization"])
        app.options(p, (c) => c.body(null, 204, CORS));
    app.get("/oauth/authorize", async (c) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        const q = Object.fromEntries(new URL(c.req.url).searchParams) as Record<string, string>;
        const X = await O();
        const r = await X.checkAuthorize(g.home || g.controlDb!, q);
        if (!r.ok) {
            if (!r.redirect || !r.back)
                return c.text(msg("err.oidc6926.badClient"), 400, NS);
            return c.redirect(X.backTo(r.back, issuer(c), { error: r.error, error_description: r.desc }), 302);
        }
        const pass = X.b64u(new TextEncoder().encode(JSON.stringify(q)));
        return c.redirect("/board#oidc=" + pass, 302);
    });
    async function withUser(c: any, fn: (x: {
        db: D1Database;
        me: import("../server/oidc6926").OidcUser;
        req: import("../server/oidc6926").AuthReq;
        client: import("../server/oidc6926").OidcClient;
        b: any;
    }) => Promise<Response>) {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        const b: any = await c.req.json().catch(() => ({}));
        const who: any = await auth(c, g, b);
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401, NS);
        if (who.kind === "dev")
            return c.json({ error: msg("err.acct6926.humanOnly") }, 403, NS);
        const home = g.home || g.controlDb!;
        const A = await import("../server/acctCenter6926");
        const acct = await A.acctWhoOf(home, Number(who.ws || g.ws || 0), Number(who.memberId));
        if (!acct)
            return c.json({ error: msg("err.acct6926.noAcct"), noAcct: true }, 403, NS);
        const X = await O();
        const r = await X.checkAuthorize(home, b?.q && typeof b.q === "object" ? b.q : {});
        if (!r.ok)
            return c.json({ error: msg("err.oidc6926.badClient") }, 400, NS);
        const me = { sub: await X.oidcSub(acct.email, String((c.env as any).OIDC_SUB_SALT)), openId: acct.openId, email: acct.email, name: String(who.name || "") };
        return fn({ db: home, me, req: r.req, client: r.client, b });
    }
    app.post("/api/board/oidc/check", (c) => withUser(c, async ({ db, me, req, client }) => {
        const X = await O();
        const silent = req.prompt !== "consent" && (client.kind === "first" || (await X.hasGrant(db, me.sub, client.clientId, req.scope)));
        if (silent)
            return c.json({ redirect: await X.approve(db, issuer(c), me, req) }, 200, NS);
        if (req.prompt === "none")
            return c.json({ redirect: X.backTo(req, issuer(c), { error: "consent_required" }) }, 200, NS);
        return c.json({ consent: { name: client.name, kind: client.kind, origin: client.origin, scope: req.scope.split(" "), email: me.email } }, 200, NS);
    }));
    app.post("/api/board/oidc/approve", (c) => withUser(c, async ({ db, me, req, b }) => {
        const X = await O();
        if (b?.allow !== true)
            return c.json({ redirect: X.backTo(req, issuer(c), { error: "access_denied" }) }, 200, NS);
        return c.json({ redirect: await X.approve(db, issuer(c), me, req) }, 200, NS);
    }));
    async function clientAuth(c: any, f: Record<string, string>): Promise<string | null> {
        const g = await guard(c);
        if (!g.ok)
            return null;
        let id = String(f.client_id || ""), secret = String(f.client_secret || "");
        const h = String(c.req.header("authorization") || "");
        if (/^Basic /i.test(h)) {
            try {
                const [a, s] = atob(h.slice(6).trim()).split(":");
                id = decodeURIComponent(a || "");
                secret = decodeURIComponent(s || "");
            }
            catch {
                return null;
            }
        }
        if (!id)
            return null;
        return (await (await O()).clientSecretOk(g.home || g.controlDb!, id, secret)) ? id : null;
    }
    async function formOf(c: any): Promise<Record<string, string>> {
        const ct = String(c.req.header("content-type") || "");
        if (/json/i.test(ct)) {
            const j: any = await c.req.json().catch(() => ({}));
            return Object.fromEntries(Object.entries(j || {}).map(([k, v]) => [k, String(v ?? "")]));
        }
        const t = await c.req.text().catch(() => "");
        return Object.fromEntries(new URLSearchParams(t));
    }
    const limited = async (c: any, k: string, max: number) => { const g = await guard(c); return (await import("../server/boardRate")).boardRateTake(g.home || g.controlDb!, "oidc6926:" + k, max, 600); };
    app.post("/oauth/token", async (c) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        if (await limited(c, "tok:" + (c.req.header("cf-connecting-ip") || ""), 120))
            return oauthErr(c, "slow_down", 429);
        const f = await formOf(c);
        const cid = await clientAuth(c, f);
        if (!cid)
            return oauthErr(c, "invalid_client", 401);
        const X = await O(), env = c.env as any, db = g.home || g.controlDb!;
        const out = f.grant_type === "authorization_code" ? await X.exchangeCode(db, String(env.ACCT_CENTER_PRIVATE_JWK), issuer(c), { clientId: cid, code: f.code, redirectUri: f.redirect_uri, verifier: f.code_verifier })
            : f.grant_type === "refresh_token" ? await X.refreshTokens(db, String(env.ACCT_CENTER_PRIVATE_JWK), issuer(c), { clientId: cid, refreshToken: f.refresh_token })
                : f.grant_type === X.DEVICE_GRANT ? await X.devicePoll(db, String(env.ACCT_CENTER_PRIVATE_JWK), issuer(c), cid, f.device_code)
                    : { error: "unsupported_grant_type" };
        if ("error" in out)
            return oauthErr(c, out.error, 400);
        return c.json(out, 200, { ...NS, ...CORS });
    });
    const ui = async (c: any) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        const h = String(c.req.header("authorization") || "");
        const tok = /^Bearer /i.test(h) ? h.slice(7).trim() : "";
        const u = tok ? await (await O()).userinfo(g.home || g.controlDb!, tok) : null;
        if (!u)
            return c.json({ error: "invalid_token" }, 401, { ...NS, ...CORS, "WWW-Authenticate": 'Bearer error="invalid_token"' });
        return c.json(u, 200, { ...NS, ...CORS });
    };
    app.get("/oauth/userinfo", ui);
    app.post("/oauth/userinfo", ui);
    app.post("/oauth/revoke", async (c) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        const f = await formOf(c);
        const cid = await clientAuth(c, f);
        if (!cid)
            return oauthErr(c, "invalid_client", 401);
        await (await O()).revokeToken(g.home || g.controlDb!, cid, f.token);
        return c.body(null, 200, { ...NS, ...CORS });
    });
    app.post("/oauth/register", async (c) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        if (await limited(c, "reg:" + (c.req.header("cf-connecting-ip") || ""), 10))
            return oauthErr(c, "slow_down", 429);
        const b: any = await c.req.json().catch(() => ({}));
        const uris = Array.isArray(b?.redirect_uris) ? b.redirect_uris.map(String) : [];
        const env = c.env as any;
        const own = [String(env.SAAS_ROOT_DOMAIN || "dlxai.ai"), "aisupers.app", "aisiteteam.com"];
        const X = await O();
        if (!uris.length || uris.some((u: string) => !X.redirectOk(u, own)))
            return oauthErr(c, "invalid_redirect_uri", 400);
        const r = await X.registerClient(g.home || g.controlDb!, { name: String(b?.client_name || new URL(uris[0]).hostname), kind: "oss", redirectUris: uris, scopes: ["openid", "email", "profile", "offline_access", "activate"] });
        if ("error" in r)
            return oauthErr(c, r.error === "redirect" ? "invalid_redirect_uri" : r.error === "busy" ? "temporarily_unavailable" : "invalid_client_metadata", r.error === "busy" ? 503 : 400);
        return c.json({ client_id: r.clientId, client_secret: r.clientSecret, client_secret_expires_at: 0, redirect_uris: uris, token_endpoint_auth_method: "client_secret_basic", grant_types: ["authorization_code", "refresh_token"] }, 201, { ...NS, ...CORS });
    });
    async function grantsRun(c: any, fn: (db: D1Database, openId: string, b: any) => Promise<Response>, read = false) {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        const b: any = read ? {} : await c.req.json().catch(() => ({}));
        const who: any = await auth(c, g, b);
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401, NS);
        if (who.kind === "dev")
            return c.json({ error: msg("err.acct6926.humanOnly") }, 403, NS);
        const acct = await (await import("../server/acctCenter6926")).acctWhoOf(g.home || g.controlDb!, Number(who.ws || g.ws || 0), Number(who.memberId));
        if (!acct)
            return c.json({ error: msg("err.acct6926.noAcct"), noAcct: true }, 403, NS);
        return fn(g.home || g.controlDb!, acct.openId, b);
    }
    app.post("/oauth/device_authorization", async (c) => {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        if (await limited(c, "dev:" + (c.req.header("cf-connecting-ip") || ""), 30))
            return oauthErr(c, "slow_down", 429);
        const f = await formOf(c);
        const cid = await clientAuth(c, f);
        if (!cid)
            return oauthErr(c, "invalid_client", 401);
        const r = await (await O()).deviceStart(g.home || g.controlDb!, issuer(c), cid, f.scope, Date.now(), f.purpose);
        if ("error" in r)
            return oauthErr(c, r.error, 400);
        return c.json(r, 200, { ...NS, ...CORS });
    });
    async function devUser(c: any, fn: (x: {
        db: D1Database;
        me: import("../server/oidc6926").OidcUser;
        b: any;
        memberId: number;
    }) => Promise<Response>) {
        const g = await guard(c);
        if (!g.ok || !ready(c.env))
            return c.notFound();
        const b: any = await c.req.json().catch(() => ({}));
        const who: any = await auth(c, g, b);
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401, NS);
        if (who.kind === "dev")
            return c.json({ error: msg("err.acct6926.humanOnly") }, 403, NS);
        const home = g.home || g.controlDb!;
        const acct = await (await import("../server/acctCenter6926")).acctWhoOf(home, Number(who.ws || g.ws || 0), Number(who.memberId));
        if (!acct)
            return c.json({ error: msg("err.acct6926.noAcct"), noAcct: true }, 403, NS);
        const X = await O();
        return fn({ db: home, me: { sub: await X.oidcSub(acct.email, String((c.env as any).OIDC_SUB_SALT)), openId: acct.openId, email: acct.email, name: String(who.name || "") }, b, memberId: Number(who.memberId) });
    }
    app.post("/api/board/oidc/device", (c) => devUser(c, async ({ db, b, memberId }) => {
        const RL = await import("../server/boardRate"), ip = String(c.req.header("cf-connecting-ip") || "");
        if (await RL.boardRateTake(db, "oidc6926:devpeek:" + memberId, 10, 600) || (ip && await RL.boardRateTake(db, "oidc6926:devpeekip:" + ip, 30, 600)))
            return c.json({ error: msg("err.oidc6926.devTooMany") }, 429, NS);
        const p = await (await O()).devicePeek(db, b?.user_code);
        if (!p)
            return c.json({ error: msg("err.oidc6926.devBad") }, 404, NS);
        return c.json({ name: p.client.name, origin: p.client.origin, kind: p.client.kind, scope: p.scope.split(" "), purpose: p.purpose }, 200, NS);
    }));
    app.post("/api/board/oidc/device/decide", (c) => devUser(c, async ({ db, me, b }) => {
        const ok = await (await O()).deviceDecide(db, me, b?.user_code, b?.allow === true);
        return ok ? c.json({ ok: true }, 200, NS) : c.json({ error: msg("err.oidc6926.devBad") }, 404, NS);
    }));
    app.get("/api/board/our-products", async (c) => {
        const g = await guard(c);
        if (!g.ok)
            return c.notFound();
        const who: any = await auth(c, g, {});
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401, NS);
        if (who.kind === "dev")
            return c.json({ products: [] }, 200, NS);
        const P = await import("../server/ourProducts6926");
        return c.json({ products: await P.productsFor(g.home || g.controlDb!, Number(who.ws || g.ws || 0), Number(who.memberId)) }, 200, NS);
    });
    app.get("/api/board/oidc/grants", (c) => grantsRun(c, async (db, openId) => c.json({ apps: await (await O()).myGrants(db, openId) }, 200, NS), true));
    app.post("/api/board/oidc/grants/revoke", (c) => grantsRun(c, async (db, openId, b) => c.json({ ok: await (await O()).revokeGrant(db, openId, String(b?.clientId || "")) }, 200, NS)));
}
