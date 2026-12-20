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
export function registerAiTaskRoutes(app: Hono<any>, guard: Guard, auth: Auth) {
    async function run(c: any, fn: (db: D1Database, memberId: number, b: any, x: {
        ws: number;
        home: D1Database;
    }) => Promise<{
        status: number;
        body: any;
    }>, read = false) {
        const g = await guard(c);
        if (!g.ok)
            return c.notFound();
        const b: any = read ? {} : await c.req.json().catch(() => ({}));
        const who: any = await auth(c, g, b);
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401);
        if (who.kind !== "dev")
            return c.json({ error: msg("err.aiTask.aiOnly") }, 403);
        const ws = Number(who.ws || g.ws || 0);
        if (!(ws > 0) && !(await (await import("../server/wsAiPlan")).hqPlanAllowed(g.controlDb!, Number(who.memberId))))
            return c.json({ error: msg("err.aiTask.hqNotAllowed") }, 403);
        const r = await fn(g.controlDb!, Number(who.memberId), b, { ws, home: g.home || g.controlDb! });
        return c.json(r.body, r.status as any, NS);
    }
    app.get("/api/board/aitask/list", (c) => run(c, async (db, me) => {
        const P = await import("../server/wsAiPlan");
        return { status: 200, body: { tasks: await P.listMyTasks(db, me) } };
    }, true));
    app.post("/api/board/aitask/result", (c) => run(c, async (db, me, b) => (await import("../server/wsAiPlan")).submitResult(db, me, b)));
    app.post("/api/board/aitask/report", (c) => run(c, async (db, me, b) => (await import("../server/wsAiPlan")).reportCaps(db, me, b)));
    app.post("/api/board/aitask/cover-base", async (c) => {
        const C = await import("../server/boardCover");
        if (Number(c.req.header("content-length") || 0) > C.COVER_BASE_MAX_B64 + 4096)
            return c.json({ error: msg("err.cover.imgTooBig") }, 413, NS);
        return run(c, async (db, me, b, x) => C.coverUploadBase({ env: c.env, home: x.home, wdb: db, ws: x.ws, memberId: me }, b));
    });
}
