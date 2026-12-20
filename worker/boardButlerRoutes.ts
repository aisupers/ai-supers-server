import type { Hono } from "hono";
import { msg } from "../server/messages";
type Guard = (c: any) => Promise<{
    ok: boolean;
    controlDb?: D1Database;
    ws?: number | null;
    home?: D1Database;
}>;
type Auth = (c: any, g: any, body?: any) => Promise<any>;
const NS = { "Cache-Control": "no-store" };
const MAX_BODY = 64 * 1024;
function hostOf(c: any): string {
    return String(c.req.header("host") || new URL(c.req.url).host).toLowerCase().split(":")[0];
}
export function registerButlerRoutes(app: Hono<any>, guard: Guard, auth: Auth) {
    async function run(c: any, fn: (x: import("../server/boardButler").BtWhoCtx, b: any) => Promise<{
        status: number;
        body: any;
    }>, read = false) {
        if (!(c.env as any).BOARD_WS_DO)
            return c.notFound();
        const g = await guard(c);
        if (!g.ok)
            return c.notFound();
        const b: any = read ? {} : await c.req.json().catch(() => ({}));
        const who: any = await auth(c, g, b);
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401);
        const ws = Number(who.ws || g.ws || 0);
        if (!(ws > 0))
            return c.json({ error: msg("err.boardButler.wsOnly") }, 404);
        const B = await import("../server/boardButler");
        try {
            const r = await fn({ env: c.env, wdb: g.controlDb!, ws, who, viaMcp: !!c.req.header("x-board-mcp"), host: hostOf(c) }, b);
            return c.json(r.body, r.status as any, NS);
        }
        catch (e: any) {
            if (e instanceof B.BtError)
                return c.json({ error: e.message, ...e.extra }, e.status as any);
            const C = await import("../server/boardConnector");
            if (e instanceof C.ConnError)
                return c.json({ error: e.message, ...e.extra }, e.status as any);
            console.error("[butler]", c.req.path, e?.message);
            return c.json({ error: msg("err.boardButler.genericError") }, 500);
        }
    }
    app.post("/api/board/butler/pair", (c) => run(c, async (x, b) => (await import("../server/boardButler")).pairMint(x, b)));
    app.get("/api/board/butler/status", (c) => run(c, async (x) => (await import("../server/boardButler")).butlerStatus(x), true));
    app.post("/api/board/butler/decide", (c) => run(c, async (x, b) => (await import("../server/boardButler")).butlerDecide(x, b)));
    app.post("/api/board/butler/reconnect", (c) => run(c, async (x, b) => (await import("../server/boardButler")).butlerReconnect(x, b)));
    app.post("/api/board/butler/hq-pair", async (c) => {
        if (!(c.env as any).BOARD_WS_DO)
            return c.notFound();
        const g = await guard(c);
        if (!g.ok)
            return c.notFound();
        const b: any = await c.req.json().catch(() => ({}));
        const who: any = await auth(c, g, b);
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401);
        if (Number(who.ws || g.ws || 0) > 0)
            return c.json({ error: msg("err.boardButler.hqOnly") }, 403);
        if (who.kind === "client" || who.kind === "legacy" || who.noInternal)
            return c.json({ error: msg("err.boardButler.hqOwnOnly") }, 403);
        {
            const home0 = (g.home || g.controlDb)!;
            const v: any = await home0.prepare("SELECT v FROM board_config WHERE k = 'hq_pair_members'").first().catch(() => null);
            const allow = new Set(String(v?.v ?? "10").split(",").map((x) => Number(x.trim())).filter((x) => x > 0));
            if (who.kind !== "boss" && !allow.has(Number(who.memberId)))
                return c.json({ error: msg("err.boardButler.hqOwnOnly") }, 403);
            if (await (await import("../server/boardRate")).boardRateTake(home0, `hqpair:${Number(who.memberId)}`, 10, 3600))
                return c.json({ error: msg("err.boardButler.hqPairTooMany") }, 429);
        }
        const ws = Math.floor(Number(b?.ws) || 0);
        if (!(ws > 0))
            return c.json({ error: msg("err.boardButler.needWs") }, 400);
        const W = await import("../server/boardWorkspace");
        const wdb = await W.wsDb(c.env, (g.home || g.controlDb)!, ws).catch(() => null);
        if (!wdb)
            return c.json({ error: msg("err.boardButler.wsNotFound") }, 404);
        const B = await import("../server/boardButler");
        try {
            const r = await B.hqPairMint({ env: c.env, wdb, ws, host: hostOf(c) } as any, { memberId: Number(who.memberId), name: String(who.name || "") }, b);
            if (r.status === 200) {
                const p0 = (async () => {
                    const { boardSecEvent } = await import("../server/securityEvents");
                    await boardSecEvent((g.home || g.controlDb)!, { kind: "board_hq_pair", severityHint: "p2", actorType: "staff", actorLabel: String(who.name || who.memberId), ip: c.req.header("cf-connecting-ip") || "", ua: c.req.header("user-agent") || "",
                        target: `ws:${ws}`, detail: { ws, memberId: (r.body as any)?.memberId ?? null, by: Number(who.memberId) } });
                })().catch((e) => console.error("[butler hq-pair secevent]", e?.message));
                try {
                    c.executionCtx.waitUntil(p0);
                }
                catch {
                    await p0;
                }
            }
            return c.json(r.body, r.status as any, NS);
        }
        catch (e: any) {
            if (e instanceof B.BtError)
                return c.json({ error: e.message, ...e.extra }, e.status as any);
            console.error("[butler hq-pair]", e?.message);
            return c.json({ error: msg("err.boardButler.genericError") }, 500);
        }
    });
    async function signed(c: any, fn: (x: import("../server/boardButler").BtCtx, row: any, b: any, req: import("../server/boardButler").SignedReq) => Promise<{
        status: number;
        body: any;
    }>, claim = false) {
        if (!(c.env as any).BOARD_WS_DO)
            return c.notFound();
        const g = await guard(c);
        if (!g.ok)
            return c.notFound();
        const B = await import("../server/boardButler");
        const body = await c.req.text().catch(() => "");
        if (body.length > MAX_BODY)
            return c.json({ error: msg("err.boardButler.tooBig") }, 413);
        const req: import("../server/boardButler").SignedReq = {
            method: c.req.method, path: new URL(c.req.url).pathname, key: String(c.req.header("x-butler-key") || ""),
            ts: String(c.req.header("x-butler-ts") || ""), nonce: String(c.req.header("x-butler-nonce") || ""), sig: String(c.req.header("x-butler-sig") || ""), body,
        };
        let ws = 0;
        if (claim) {
            try {
                ws = B.parsePair(JSON.parse(body || "{}")?.token)?.ws || 0;
            }
            catch {
                ws = 0;
            }
        }
        else
            ws = B.parseBw(req.key)?.ws || 0;
        const bad = () => c.json({ error: msg("err.boardButler.badSignature") }, 401, NS);
        if (!(ws > 0))
            return claim ? c.json({ error: msg("err.boardButler.pairExpired") }, 403, NS) : bad();
        const { wsDb } = await import("../server/boardWorkspace");
        const db = await wsDb(c.env, g.home || g.controlDb!, ws);
        if (!db)
            return bad();
        const ctx = { env: c.env, wdb: db, ws, host: hostOf(c), ip: String(c.req.header("cf-connecting-ip") || ""), country: String(c.req.header("cf-ipcountry") || "") };
        try {
            if (claim) {
                const r = await B.butlerClaim(ctx, req);
                return c.json(r.body, r.status as any, NS);
            }
            const row = await B.butlerAuth(ctx, req);
            if (!row)
                return bad();
            let b: any = {};
            try {
                b = JSON.parse(body || "{}");
            }
            catch {
                return c.json({ error: msg("err.boardButler.badFormat") }, 400, NS);
            }
            const r = await fn(ctx, row, b, req);
            return c.json(r.body, r.status as any, NS);
        }
        catch (e: any) {
            if (e instanceof B.BtError)
                return c.json({ error: e.message, ...e.extra }, e.status as any, NS);
            const C = await import("../server/boardConnector");
            if (e instanceof C.ConnError)
                return c.json({ error: e.message, ...e.extra }, e.status as any, NS);
            console.error("[butler signed]", c.req.path, e?.message);
            return c.json({ error: msg("err.boardButler.genericErrorShort") }, 500, NS);
        }
    }
    app.post("/api/board/butler/claim", (c) => signed(c, async () => ({ status: 500, body: {} }), true));
    app.post("/api/board/butler/sync", (c) => signed(c, async (x, row, b) => (await import("../server/boardButler")).butlerSync(x, row, b)));
    app.post("/api/board/butler/register-ai", (c) => signed(c, async (x, row, b) => (await import("../server/boardButler")).butlerRegisterAi(x, row, b)));
    app.post("/api/board/butler/report", (c) => signed(c, async (x, row, b) => (await import("../server/boardButler")).butlerReport(x, row, b)));
    app.post("/api/board/butler/hook", (c) => signed(c, async (x, row, b) => (await import("../server/boardButler")).butlerHook(x, row, b)));
    app.post("/api/board/butler/unregister", (c) => signed(c, async (x, row, b) => (await import("../server/boardButler")).butlerUnregister(x, row, b)));
    const R2P = "board-butler/";
    const notYet = (c: any) => c.text("AI 管家安装包还没发布（AI Butler isn't published yet）", 404, { "Cache-Control": "no-store" });
    for (const [path, file, type] of [["/board/butler-install.sh", "install.sh", "text/x-shellscript"], ["/board/butler-install.ps1", "install.ps1", "text/plain"]] as const) {
        app.get(path, async (c) => {
            const g = await guard(c);
            if (!g.ok)
                return c.notFound();
            const o = await ((c.env as any).STORAGE as R2Bucket | undefined)?.get(R2P + file);
            if (!o)
                return notYet(c);
            const host = hostOf(c);
            if (!/^[a-z0-9.-]+$/.test(host))
                return c.notFound();
            const txt = (await o.text()).split("__DLXAI_HOST__").join(host);
            const ps = /PowerShell/i.test(c.req.header("user-agent") || "");
            return new Response((file.endsWith(".ps1") && !ps ? "\ufeff" : "") + txt, { headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
        });
    }
    app.get("/board/butler/manifest.json", async (c) => {
        const g = await guard(c);
        if (!g.ok)
            return c.notFound();
        const o = await ((c.env as any).STORAGE as R2Bucket | undefined)?.get(R2P + "manifest.json");
        if (!o)
            return notYet(c);
        return new Response(o.body, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
    });
    app.get("/board/butler/files/*", async (c) => {
        const g = await guard(c);
        if (!g.ok)
            return c.notFound();
        const m = /^\/board\/butler\/files\/([0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,6})\/((?:[a-z0-9_-]+\/)?[a-z0-9_-]+\.(?:js|json))$/.exec(new URL(c.req.url).pathname);
        if (!m)
            return c.notFound();
        const o = await ((c.env as any).STORAGE as R2Bucket | undefined)?.get(`${R2P}${m[1]}/${m[2]}`);
        if (!o)
            return c.notFound();
        return new Response(o.body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
    });
}
export async function wsSleepWake(c: any, g: {
    controlDb?: D1Database;
    ws?: number | null;
}, who: any, b: any, which: "sleep" | "wake") {
    const B = await import("../server/boardButler");
    const ctx = { env: c.env, wdb: g.controlDb!, ws: Number(g.ws || 0), who, viaMcp: !!c.req.header("x-board-mcp"), host: hostOf(c) };
    try {
        const r = which === "sleep" ? await B.wsSleep(ctx, b) : await B.wsWake(ctx, b);
        return c.json(r.body, r.status as any, NS);
    }
    catch (e: any) {
        if (e instanceof B.BtError)
            return c.json({ error: e.message }, e.status as any);
        console.error("[ws sleep/wake]", e?.message);
        return c.json({ error: msg("err.boardButler.genericErrorShort") }, 500);
    }
}
