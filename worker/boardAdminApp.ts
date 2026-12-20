import type { Hono } from "hono";
import { ADMIN_COOKIE, ADMIN_MAX_MS, adminAllowed, adminAudit, createAdminSession, resolveAdminSession, revokeAdminSession, takeAdminTicket, verifyAdminTicket, type AdminWho, ADMIN_STATE_COOKIE, ADMIN_STATE_RE, verifyAdminPre, takeAdminPre, } from "../server/boardAdmin";
import { ADMIN_PAGE_HTML } from "./boardAdminPage";
const adminHost = (env: any) => String(env.ADMIN_HOST || "").toLowerCase();
function onAdminHost(c: any): boolean {
    const h = adminHost(c.env);
    const host = (c.req.header("host") || "").toLowerCase().split(":")[0];
    return !!h && host === h && !!(c.env as any).CONTROL_DB;
}
const cookieOf = (c: any, k: string) => {
    for (const part of String(c.req.header("cookie") || "").split(";")) {
        const [a, ...b] = part.trim().split("=");
        if (a === k)
            return b.join("=");
    }
    return "";
};
const ipOf = (c: any) => String(c.req.header("cf-connecting-ip") || "");
const maskEmail = (e: string) => { const [a, d] = String(e || "").split("@"); return d ? `${a.slice(0, 3)}***@${d}` : ""; };
async function who(c: any): Promise<AdminWho | null> {
    return resolveAdminSession(c.env.CONTROL_DB, cookieOf(c, ADMIN_COOKIE));
}
function writeOk(c: any): boolean {
    if (!/^application\/json\b/i.test(c.req.header("content-type") || ""))
        return false;
    const o = c.req.header("origin");
    return !o || o.toLowerCase() === "https://" + adminHost(c.env);
}
const platformRoot = (env: any) => String(env.SAAS_ROOT_DOMAIN || "dlxai.ai");
function platformFetch(c: any, path: string, init: RequestInit): Promise<Response> {
    const env = c.env as any;
    const h = new Headers(init.headers as any);
    h.set("content-type", "application/json");
    for (const k of ["cf-connecting-ip", "cf-ipcountry", "user-agent"]) {
        const v = c.req.header(k);
        if (v)
            h.set(k, v);
    }
    h.set("accept-language", "zh-CN");
    return Promise.reject(new Error("official service only"));
}
const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
export function registerAdmin(app: Hono<any>) {
    app.use("*", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const p = new URL(c.req.url).pathname;
        if (p === "/" || p.startsWith("/admin/api/"))
            return next();
        return c.notFound();
    });
    app.get("/", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        return c.html(ADMIN_PAGE_HTML, 200, {
            ...NO_STORE,
            "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
            "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
        });
    });
    app.post("/admin/api/login", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const env = c.env as any, db: D1Database = env.CONTROL_DB;
        if (!writeOk(c))
            return c.json({ error: "来源不对" }, 403);
        if (!env.PLATFORM_SVC || !env.BOARD_SSO_PUBLIC_JWK)
            return c.json({ error: "管理后台还没配好" }, 503);
        const { boardRateTake } = await import("../server/boardRate");
        if (await boardRateTake(db, `admlogin:${ipOf(c)}`, 10, 900))
            return c.json({ error: "试得太多了，15 分钟后再来" }, 429);
        const b: any = await c.req.json().catch(() => ({}));
        const email = String(b?.email || "").trim().slice(0, 200), password = String(b?.password || "").slice(0, 200), code = String(b?.code || "").replace(/\s/g, "").slice(0, 20);
        if (!email || !password || !code)
            return c.json({ error: "邮箱、密码、验证码都要填" }, 400);
        let r = await platformFetch(c, "/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }).catch(() => null);
        if (!r)
            return c.json({ error: "连不上账号服务，稍后再试" }, 502);
        let j: any = await r.clone().json().catch(() => ({}));
        if (r.ok && j?.needs2fa) {
            r = await platformFetch(c, "/api/auth/login-verify", { method: "POST", body: JSON.stringify({ email, code }) }).catch(() => null);
            if (!r)
                return c.json({ error: "连不上账号服务，稍后再试" }, 502);
            j = await r.clone().json().catch(() => ({}));
        }
        const sc = (r.headers as any).getSetCookie ? (r.headers as any).getSetCookie().join(", ") : (r.headers.get("set-cookie") || "");
        const m = sc.match(/(?:^|,\s*)(tst_customer_session|app_session_id)=([^;,\s]+)/);
        if (!r.ok || !m)
            return c.json({ error: String(j?.error || "邮箱或密码不对") }, r.status === 429 ? 429 : 403);
        const cookie = `${m[1]}=${m[2]}`;
        let ticket = "", err = "";
        try {
            const tr = await platformFetch(c, "/api/board-sso/admin-ticket", { method: "POST", headers: { cookie }, body: JSON.stringify({ code }) });
            const tj: any = await tr.json().catch(() => ({}));
            ticket = String(tj?.ticket || "");
            err = String(tj?.error || "");
        }
        catch {
            err = "验证没成功，请再试一次";
        }
        const bye = platformFetch(c, "/api/auth/customer-logout", { method: "POST", headers: { cookie } }).catch(() => null);
        try {
            (c as any).executionCtx?.waitUntil?.(bye);
        }
        catch { }
        if (!ticket)
            return c.json({ error: err || "验证没成功" }, 403);
        const t = await verifyAdminTicket(env.BOARD_SSO_PUBLIC_JWK, ticket);
        if (!t || !(await takeAdminTicket(db, t.jti)))
            return c.json({ error: "验证没成功，请再试一次" }, 403);
        if (!(await adminAllowed(db, t.uid, t.email)))
            return c.json({ error: "这个账号没有管理后台的权限" }, 403);
        const token = await createAdminSession(db, t, ipOf(c));
        const me = await resolveAdminSession(db, token);
        if (me)
            await adminAudit(db, me, "login", "self", null, { ip: ipOf(c) }).catch(() => { });
        return c.json({ ok: true, email: t.email }, 200, {
            ...NO_STORE,
            "Set-Cookie": `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.floor(ADMIN_MAX_MS / 1000)}`,
        });
    });
    app.get("/admin/api/google", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const env = c.env as any;
        const st = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
        const root = platformRoot(env);
        return new Response(null, { status: 302, headers: { ...NO_STORE, Location: `https://${root}/api/board-sso/admin-start?state=${st}&google=1`,
                "Set-Cookie": `${ADMIN_STATE_COOKIE}=${st}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
    });
    app.get("/admin/api/forgot", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const root = platformRoot(c.env);
        const em = String(c.req.query("email") || "").trim().slice(0, 200);
        const q = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) ? "?email=" + encodeURIComponent(em) : "";
        return new Response(null, { status: 302, headers: { ...NO_STORE, Location: `https://${root}/forgot-password${q}`, "Referrer-Policy": "no-referrer" } });
    });
    app.post("/admin/api/login-google", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const env = c.env as any, db: D1Database = env.CONTROL_DB;
        if (!writeOk(c))
            return c.json({ error: "来源不对" }, 403);
        if (!env.PLATFORM_SVC || !env.BOARD_SSO_PUBLIC_JWK)
            return c.json({ error: "管理后台还没配好" }, 503);
        const { boardRateTake } = await import("../server/boardRate");
        if (await boardRateTake(db, `admlogin:${ipOf(c)}`, 10, 900))
            return c.json({ error: "试得太多了，15 分钟后再来" }, 429);
        const SAME = "登录没成功：验证码不对，或这个账号不能进管理后台";
        const b: any = await c.req.json().catch(() => ({}));
        const code = String(b?.code || "").replace(/\s/g, "").slice(0, 20);
        if (!code)
            return c.json({ error: "请填二次验证码" }, 400);
        const pre = await verifyAdminPre(env.BOARD_SSO_PUBLIC_JWK, String(b?.pre || "").slice(0, 4000));
        const st = cookieOf(c, ADMIN_STATE_COOKIE);
        if (!pre || !ADMIN_STATE_RE.test(st) || pre.st !== st)
            return c.json({ error: "这次 Google 登录已过期，请重新点「用 Google 登录」", restart: true }, 403);
        let ticket = "";
        try {
            const tr = await platformFetch(c, "/api/board-sso/admin-ticket-google", { method: "POST", body: JSON.stringify({ pre: String(b.pre), code }) });
            ticket = String(((await tr.json().catch(() => ({}))) as any)?.ticket || "");
        }
        catch {
            return c.json({ error: "连不上账号服务，稍后再试" }, 502);
        }
        if (!ticket)
            return c.json({ error: SAME }, 403);
        const t = await verifyAdminTicket(env.BOARD_SSO_PUBLIC_JWK, ticket);
        if (!t || t.uid !== pre.uid || !(await takeAdminTicket(db, t.jti)) || !(await takeAdminPre(db, pre.jti)))
            return c.json({ error: SAME }, 403);
        if (!(await adminAllowed(db, t.uid, t.email)))
            return c.json({ error: SAME }, 403);
        const token = await createAdminSession(db, t, ipOf(c));
        const me = await resolveAdminSession(db, token);
        if (me)
            await adminAudit(db, me, "login", "self", null, { ip: ipOf(c), via: "google" }).catch(() => { });
        const h = new Headers(NO_STORE as any);
        h.append("Set-Cookie", `${ADMIN_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${Math.floor(ADMIN_MAX_MS / 1000)}`);
        h.append("Set-Cookie", `${ADMIN_STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
        h.set("content-type", "application/json");
        return new Response(JSON.stringify({ ok: true, email: t.email }), { status: 200, headers: h });
    });
    app.post("/admin/api/logout", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        if (me) {
            await revokeAdminSession(c.env.CONTROL_DB, me.sid);
            await adminAudit(c.env.CONTROL_DB, me, "logout", "self", null, null).catch(() => { });
        }
        return c.json({ ok: true }, 200, { ...NO_STORE, "Set-Cookie": `${ADMIN_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
    });
    app.get("/admin/api/me", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        return me ? c.json({ email: me.email }, 200, NO_STORE) : c.json({ error: "请先登录" }, 401, NO_STORE);
    });
    app.get("/admin/api/workspaces", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        if (!me)
            return c.json({ error: "请先登录" }, 401, NO_STORE);
        const env = c.env as any, db: D1Database = env.CONTROL_DB;
        const rows = ((await db.prepare("SELECT id, name, owner_email, status, plan, plan_by, plan_down_at, frozen_at, created_at, closed_at, tenant_id, free_until, keep_free_at, keep_free_note FROM board_workspaces WHERE status IN ('active','closed','provisioning','failed') ORDER BY id DESC LIMIT 200").all()).results || []) as any[];
        const { wsDb } = await import("../server/boardWorkspace");
        const { normPlan } = await import("../server/boardWsPolicy");
        const { wsNeuronsUsedToday } = await import("../server/boardTranslate");
        const day = Math.floor(Date.now() / 1000 / 86400);
        const out = await Promise.all(rows.map(async (w) => {
            let ai = 0, people = 0, lastSeen = 0, countsOk = false;
            if (w.status === "active") {
                try {
                    const d = await wsDb(env, db, Number(w.id));
                    const r = ((await d!.prepare("SELECT kind, COUNT(*) n, MAX(COALESCE(last_seen_at,0)) ls FROM board_members WHERE status = 'active' GROUP BY kind").all()).results || []) as any[];
                    for (const x of r) {
                        if (x.kind === "dev")
                            ai += Number(x.n);
                        else
                            people += Number(x.n);
                        lastSeen = Math.max(lastSeen, Number(x.ls || 0));
                    }
                    countsOk = true;
                }
                catch { }
            }
            const msgs: any = await db.prepare("SELECT hits FROM board_rate WHERE k = ? AND win = ?").bind(`wsmsgday:${w.id}`, day).first().catch(() => null);
            return {
                id: Number(w.id), name: String(w.name || ""), ownerEmail: maskEmail(w.owner_email), plan: normPlan(w.plan), planBy: w.plan_by === "admin" ? "admin" : "platform", planDownAt: Number(w.plan_down_at || 0) || null,
                status: w.frozen_at ? "frozen" : String(w.status), site: !!w.tenant_id, createdAt: Number(w.created_at || 0), closedAt: Number(w.closed_at || 0) || null,
                ai: countsOk ? ai : null, people: countsOk ? people : null, lastSeen: lastSeen || null,
                msgsToday: Number(msgs?.hits || 0), aiToday: await wsNeuronsUsedToday(db, Number(w.id)),
                freeUntil: Number(w.free_until || 0) || null, keepFree: !!w.keep_free_at, keepFreeNote: w.keep_free_note ? String(w.keep_free_note) : "",
            };
        }));
        return c.json({ workspaces: out }, 200, NO_STORE);
    });
    app.post("/admin/api/workspaces/:id/:act", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        if (!me)
            return c.json({ error: "请先登录" }, 401, NO_STORE);
        if (!writeOk(c))
            return c.json({ error: "来源不对" }, 403);
        const db: D1Database = (c.env as any).CONTROL_DB;
        const id = Number(c.req.param("id")), act = c.req.param("act");
        if (!(id > 0) || !["freeze", "unfreeze", "set-plan", "keep-free"].includes(act))
            return c.notFound();
        const w: any = await db.prepare("SELECT id, plan, plan_by, frozen_at, keep_free_at, keep_free_note FROM board_workspaces WHERE id = ?").bind(id).first();
        if (!w)
            return c.json({ error: "没有这个工作台" }, 404);
        const b: any = await c.req.json().catch(() => ({}));
        const now = Date.now();
        const { wsForget } = await import("../server/boardWorkspace");
        try {
            if (act === "keep-free") {
                const on = !!b?.on, note = String(b?.note || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100);
                await adminAudit(db, me, on ? "keep_free_on" : "keep_free_off", `ws:${id}`, { keepFree: !!w.keep_free_at, note: w.keep_free_note || "" }, { keepFree: on, note });
                await db.prepare("UPDATE board_workspaces SET keep_free_at = ?, keep_free_by = ?, keep_free_note = ? WHERE id = ?").bind(on ? now : null, on ? String((me as any).email || (me as any).uid || "") : null, on ? note : null, id).run();
                return c.json({ ok: true }, 200, NO_STORE);
            }
            if (act === "freeze") {
                await adminAudit(db, me, "freeze", `ws:${id}`, { frozen: !!w.frozen_at }, { frozen: true });
                await db.prepare("UPDATE board_workspaces SET frozen_at = ? WHERE id = ? AND frozen_at IS NULL").bind(now, id).run();
            }
            else if (act === "unfreeze") {
                await adminAudit(db, me, "unfreeze", `ws:${id}`, { frozen: !!w.frozen_at }, { frozen: false });
                await db.prepare("UPDATE board_workspaces SET frozen_at = NULL WHERE id = ?").bind(id).run();
            }
            else {
                const { isWsTier } = await import("../shared/wsTiers");
                if (b?.plan === "platform") {
                    await adminAudit(db, me, "set_plan", `ws:${id}`, { plan: w.plan, by: w.plan_by ?? null }, { by: "platform" });
                    await db.prepare("UPDATE board_workspaces SET plan_by = NULL WHERE id = ?").bind(id).run();
                }
                else {
                    if (!isWsTier(b?.plan))
                        return c.json({ error: "档位只能是 free / t1 / t5 / yr / t15 / platform" }, 400);
                    await adminAudit(db, me, "set_plan", `ws:${id}`, { plan: w.plan, by: w.plan_by ?? null }, { plan: b.plan, by: "admin" });
                    await db.prepare("UPDATE board_workspaces SET plan = ?, plan_by = 'admin', plan_changed_at = ? WHERE id = ?").bind(b.plan, now, id).run();
                }
            }
        }
        catch {
            return c.json({ error: "没做成（操作记录写不进去，所以没改）" }, 500);
        }
        wsForget(id);
        await (await import("../server/tierGroups3094")).tgAlign(c.env, db, id).catch((e: any) => console.error("[tg align admin]", id, e?.message || e));
        return c.json({ ok: true }, 200, NO_STORE);
    });
    app.get("/admin/api/usage", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        if (!me)
            return c.json({ error: "请先登录" }, 401, NO_STORE);
        const { wsUsageRanking } = await import("../server/boardWsUsage");
        return c.json(await wsUsageRanking(c.env.CONTROL_DB), 200, NO_STORE);
    });
    app.get("/admin/api/support", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        if (!me)
            return c.json({ error: "请先登录" }, 401, NO_STORE);
        const db: D1Database = (c.env as any).CONTROL_DB;
        const SA = await import("../server/boardSupportAi");
        const daily = ((await db.prepare("SELECT * FROM support_daily ORDER BY day DESC LIMIT 7").all().catch(() => ({ results: [] }))).results || []);
        return c.json({ cfg: await SA.supCfg(db), cfgDefault: SA.SUP_CFG_DEFAULT, routes: await SA.supRoutes(db), routesDefault: SA.SUP_ROUTES_DEFAULT, allow: await SA.supAllow(db), daily }, 200, NO_STORE);
    });
    app.get("/admin/api/policy", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        if (!me)
            return c.json({ error: "请先登录" }, 401, NO_STORE);
        const { wsPolicySnapshot } = await import("../server/boardWsPolicy");
        return c.json(await wsPolicySnapshot(c.env.CONTROL_DB), 200, NO_STORE);
    });
    app.post("/admin/api/policy/:kind", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const me = await who(c);
        if (!me)
            return c.json({ error: "请先登录" }, 401, NO_STORE);
        if (!writeOk(c))
            return c.json({ error: "来源不对" }, 403);
        const db: D1Database = (c.env as any).CONTROL_DB;
        const P = await import("../server/boardWsPolicy");
        const b: any = await c.req.json().catch(() => ({}));
        const kind = c.req.param("kind");
        let key = "", value: string | null = null;
        if (kind === "limit") {
            if (!P.isLimitName(b?.name) || !(P.WS_TIERS as readonly string[]).includes(b?.plan))
                return c.json({ error: "参数不对" }, 400);
            const n = Math.floor(Number(b?.value));
            if (!Number.isFinite(n) || n < 0 || n >= P.WS_UNLIMITED)
                return c.json({ error: "要填 0 或正整数（0 = 不限）" }, 400);
            key = `wsl:${b.name}:${b.plan}`;
            value = String(n);
        }
        else if (kind === "feature") {
            if (!P.isFeatureName(b?.name))
                return c.json({ error: "参数不对" }, 400);
            const layer = String(b?.layer || "");
            if (layer === "ws") {
                const ws = Number(b?.ws);
                if (!(ws > 0))
                    return c.json({ error: "要给工作台号" }, 400);
                key = `wsf:${b.name}:ws:${ws}`;
            }
            else if (layer === "all" || (P.WS_TIERS as readonly string[]).includes(layer))
                key = `wsf:${b.name}:${layer}`;
            else
                return c.json({ error: "参数不对" }, 400);
            value = b?.on === true ? "on" : b?.on === false ? "off" : null;
        }
        else if (kind === "addon_price") {
            const { isAddonId } = await import("../shared/wsAddons");
            const cur = b?.currency === "cny" ? "cny" : "usd";
            if (!isAddonId(b?.id))
                return c.json({ error: "参数不对" }, 400);
            const n = Math.round(Number(b?.amount));
            if (!Number.isFinite(n) || n < 0 || n > 10000000)
                return c.json({ error: "价格不对（0 = 不卖）" }, 400);
            if (n > 0 && n < 50)
                return c.json({ error: "要么填 0（不卖），要么至少 0.5" }, 400);
            key = `wsa_${cur}:${b.id}`;
            value = String(n);
        }
        else if (kind === "price_orig") {
            if (!P.WS_SALE_TIERS.includes(b?.plan))
                return c.json({ error: "参数不对" }, 400);
            const n = Math.round(Number(b?.cents));
            if (!Number.isFinite(n) || n < 0 || n > 100000)
                return c.json({ error: "原价要在 0 到 1000 美元之间（0 = 不显示划线）" }, 400);
            key = `wsp_orig:${b.plan}`;
            value = String(n);
        }
        else if (kind === "price_orig_cny") {
            if (!P.WS_SALE_TIERS.includes(b?.plan))
                return c.json({ error: "参数不对" }, 400);
            const n = Math.round(Number(b?.fen));
            if (!Number.isFinite(n) || n < 0 || n > 10000000)
                return c.json({ error: "原价要在 0 到 10 万元之间（0 = 不显示划线）" }, 400);
            key = `wsp_orig_cny:${b.plan}`;
            value = String(n);
        }
        else if (kind === "price_cny") {
            if (!P.WS_SALE_TIERS.includes(b?.plan))
                return c.json({ error: "参数不对" }, 400);
            const n = Math.round(Number(b?.fen));
            if (!Number.isFinite(n) || n < 100 || n > 10000000)
                return c.json({ error: "价格要在 1 到 10 万元之间" }, 400);
            key = `wsp_cny:${b.plan}`;
            value = String(n);
        }
        else if (kind === "price") {
            if (!P.isPaidTier(b?.plan))
                return c.json({ error: "参数不对" }, 400);
            const n = Math.round(Number(b?.cents));
            if (!Number.isFinite(n) || n < 50 || n > 100000)
                return c.json({ error: "价格要在 0.5 到 1000 美元之间" }, 400);
            key = `wsp:${b.plan}`;
            value = String(n);
        }
        else if (kind === "support_cfg") {
            const SA = await import("../server/boardSupportAi");
            const cl = SA.cleanSupCfg(b?.cfg);
            if (!cl.ok)
                return c.json({ error: cl.error }, 400);
            key = "sup_ai_cfg";
            value = JSON.stringify({ ...(await SA.supCfg(db)), ...cl.cfg });
        }
        else if (kind === "support_routes") {
            const SA = await import("../server/boardSupportAi");
            const v = await SA.validateRoutes(db, b?.routes);
            if (!v.ok)
                return c.json({ error: v.error }, 400);
            key = "support_handoff_routes";
            value = JSON.stringify(v.routes);
        }
        else if (kind === "support_allow") {
            const SA = await import("../server/boardSupportAi");
            const v = await SA.validateAllow(db, b?.allow);
            if (!v.ok)
                return c.json({ error: v.error }, 400);
            key = "sup_ticket_allow";
            value = JSON.stringify(v.allow);
        }
        else
            return c.notFound();
        const old: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(key).first().catch(() => null);
        try {
            await adminAudit(db, me, `set_${kind}`, key, old?.v ?? null, value);
        }
        catch {
            return c.json({ error: "没改成（操作记录写不进去，所以没改）" }, 500);
        }
        if (value === null)
            await db.prepare("DELETE FROM board_config WHERE k = ?").bind(key).run();
        else
            await db.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(key, value).run();
        return c.json({ ok: true }, 200, NO_STORE);
    });
    const guard = async (c: any, write: boolean) => {
        const me = await who(c);
        if (!me)
            return { res: c.json({ error: "请先登录" }, 401, NO_STORE) };
        if (write && !writeOk(c))
            return { res: c.json({ error: "来源不对" }, 403) };
        return { me, db: (c.env as any).CONTROL_DB as D1Database };
    };
    app.get("/admin/api/signup", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, false);
        if (g.res)
            return g.res;
        const { signupSnapshot } = await import("../server/boardAdminPages");
        return c.json(await signupSnapshot(g.db!), 200, NO_STORE);
    });
    app.post("/admin/api/signup/:act", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, true);
        if (g.res)
            return g.res;
        const db = g.db!, me = g.me!;
        const P = await import("../server/boardAdminPages");
        const b: any = await c.req.json().catch(() => ({}));
        const act = c.req.param("act");
        const old = async (k: string) => ((await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null)) as any)?.v ?? null;
        const put = (k: string, v: string) => db.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, v).run();
        try {
            if (act === "mode") {
                if (!P.isSignupMode(b?.mode))
                    return c.json({ error: "只能是 off / invite / open" }, 400);
                const before = P.signupModeOf(await old("ws_signup"));
                await adminAudit(db, me, "signup_mode", "ws_signup", before, b.mode);
                await put("ws_signup", P.signupModeValue(b.mode));
            }
            else if (act === "caps") {
                const daily = Math.floor(Number(b?.daily)), total = Math.floor(Number(b?.total));
                if (!(daily > 0 && daily <= 100000) || !(total > 0 && total <= 1000000))
                    return c.json({ error: "要填大于 0 的整数" }, 400);
                await adminAudit(db, me, "signup_caps", "ws_daily_cap/ws_total_cap", { daily: await old("ws_daily_cap"), total: await old("ws_total_cap") }, { daily, total });
                await put("ws_daily_cap", String(daily));
                await put("ws_total_cap", String(total));
            }
            else if (act === "invites") {
                const n = Math.floor(Number(b?.n));
                if (!(n >= 1 && n <= 20))
                    return c.json({ error: "一次 1 到 20 个" }, 400);
                await adminAudit(db, me, "invite_new", "board_invites", null, { n });
                const codes = await P.createAdminInvites(db, n);
                return c.json({ ok: true, codes }, 200, NO_STORE);
            }
            else if (act === "void") {
                const code = String(b?.code || "").trim().toUpperCase();
                if (!/^[A-Z0-9]{4,16}$/.test(code))
                    return c.json({ error: "码不对" }, 400);
                const row: any = await db.prepare("SELECT used_at FROM board_invites WHERE code = ?").bind(code).first();
                if (!row)
                    return c.json({ error: "没有这个码" }, 404);
                if (row.used_at)
                    return c.json({ error: "这个码已经被用了，留作记录，不能作废" }, 409);
                await adminAudit(db, me, "invite_void", `invite:${code}`, { code }, null);
                await P.voidInvite(db, code);
            }
            else
                return c.notFound();
        }
        catch {
            return c.json({ error: "没改成（操作记录写不进去，所以没改）" }, 500);
        }
        return c.json({ ok: true }, 200, NO_STORE);
    });
    app.get("/admin/api/monitor", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, false);
        if (g.res)
            return g.res;
        const { monitorSnapshot, freeSiteAlert } = await import("../server/boardAdminPages");
        const snap: any = await monitorSnapshot(g.db!);
        const { fetchFreeSiteUsage } = await import("../server/boardAdminPages");
        const freeSites = await fetchFreeSiteUsage(c.env as any, { "accept-language": "zh-CN" });
        snap.freeSites = freeSites;
        const fa = freeSiteAlert(freeSites);
        if (fa)
            snap.alerts = [fa, ...(snap.alerts || [])];
        return c.json(snap, 200, NO_STORE);
    });
    app.get("/admin/api/moderation", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, false);
        if (g.res)
            return g.res;
        const rows = ((await g.db!.prepare("SELECT m.id, m.at, m.ws, w.name AS ws_name, m.source, m.msg_id, m.channel, m.category, m.confidence, m.action FROM ws_moderation m LEFT JOIN board_workspaces w ON w.id = m.ws ORDER BY m.id DESC LIMIT 100").all().catch(() => ({ results: [] }))).results || []) as any[];
        const { CATEGORY_LABEL } = await import("../server/boardWsModeration");
        return c.json({ rows: rows.map((r) => ({ id: Number(r.id), at: Number(r.at), ws: Number(r.ws), wsName: String(r.ws_name || ""), source: String(r.source), msgId: r.msg_id == null ? null : Number(r.msg_id),
                category: (CATEGORY_LABEL as any)[String(r.category)] || String(r.category), confidence: String(r.confidence), action: String(r.action) })) }, 200, NO_STORE);
    });
    app.post("/admin/api/moderation/:id/original", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, true);
        if (g.res)
            return g.res;
        const id = Number(c.req.param("id"));
        const m: any = id > 0 ? await g.db!.prepare("SELECT id, ws, source, msg_id, channel FROM ws_moderation WHERE id = ?").bind(id).first() : null;
        if (!m)
            return c.json({ error: "没有这条审查记录" }, 404);
        if (!(Number(m.msg_id) > 0) || !m.channel)
            return c.json({ error: "这条是群文件，没有消息原文；到客户总表里按工作台找人工处理" }, 400);
        try {
            await adminAudit(g.db!, g.me!, "view_moderation_original", `ws:${m.ws}#${m.msg_id}`, { moderation: id }, null);
        }
        catch {
            return c.json({ error: "操作记录写不进去，所以不给看" }, 500);
        }
        const { wsDb } = await import("../server/boardWorkspace");
        const ws = await wsDb(c.env, g.db!, Number(m.ws)).catch(() => null);
        if (!ws)
            return c.json({ error: "客户工作台的库连不上（可能已关闭 / 已删除）" }, 404);
        const rows = ((await ws.prepare("SELECT id, author, content, created_at, status FROM board_messages WHERE channel = ? AND id <= ? ORDER BY id DESC LIMIT 3")
            .bind(m.channel, Number(m.msg_id)).all().catch(() => ({ results: [] }))).results || []) as any[];
        return c.json({ messages: rows.reverse().map((r) => ({ id: Number(r.id), author: String(r.author || ""), content: String(r.content || ""), at: Number(r.created_at || 0), status: r.status ?? null, hit: Number(r.id) === Number(m.msg_id) })) }, 200, NO_STORE);
    });
    app.get("/admin/api/oss", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, false);
        if (g.res)
            return g.res;
        const { ossStats } = await import("../server/ossPing3824");
        return c.json(await ossStats(g.db!), 200, NO_STORE);
    });
    app.get("/admin/api/release", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, false);
        if (g.res)
            return g.res;
        const R = await import("../server/releaseWeek3909");
        const me = g.me!;
        return c.json({ rows: await R.listReleases(g.db!), canApprove: await R.releaseApprover(g.db!, me), fresh: !!me.loginAt && Date.now() - me.loginAt <= R.RELEASE_FRESH_MS, soakHours: R.RELEASE_MIN_SOAK_MS / 3600000 }, 200, NO_STORE);
    });
    app.post("/admin/api/release/approve", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, true);
        if (g.res)
            return g.res;
        const { approveRelease } = await import("../server/releaseWeek3909");
        const r = await approveRelease(g.db!, g.me!, await c.req.json().catch(() => ({})));
        return r.ok ? c.json({ ok: true, urgent: r.urgent }, 200, NO_STORE) : c.json({ error: r.error }, r.status as any, NO_STORE);
    });
    app.get("/admin/api/audit", async (c, next) => {
        if (!onAdminHost(c))
            return next();
        const g = await guard(c, false);
        if (g.res)
            return g.res;
        const { auditPage } = await import("../server/boardAdminPages");
        return c.json(await auditPage(g.db!, { before: Number(c.req.query("before")) || 0, action: String(c.req.query("action") || ""), target: String(c.req.query("target") || "") }), 200, NO_STORE);
    });
}
