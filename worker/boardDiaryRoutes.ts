import type { Hono } from "hono";
import { msg } from "../server/messages";
type Deps = {
    boardGuard: (c: any) => Promise<any>;
    boardAuth: (c: any, g: any, body?: any) => Promise<any>;
    plgAllowed: (c: any, g: any, who: any) => Promise<boolean>;
};
export function registerBoardDiary(app: Hono<any>, d: Deps) {
    async function ctxOf(c: any): Promise<import("../server/boardDiary").DyRouteCtx | Response> {
        if (!(c.env as any).BOARD_WS_DO)
            return c.notFound();
        const g = await d.boardGuard(c);
        if (!g.ok)
            return c.notFound();
        const who: any = await d.boardAuth(c, g);
        if (!who || who.memberId == null)
            return c.json({ error: msg("err.boardSite.badKey") }, 401);
        if (!(await d.plgAllowed(c, g, who)))
            return c.json({ error: msg("err.boardDiary.pluginNotOpen") }, 403);
        return { env: c.env, home: g.home!, wdb: g.controlDb!, ws: Number(who.ws || g.ws || 0), who };
    }
    const isRes = (x: unknown): x is Response => x instanceof Response;
    const send = (c: any, r: {
        status: number;
        body: any;
    }) => c.json(r.body, r.status as any, { "Cache-Control": "no-store" });
    const noMcp = (c: any) => (c.req.header("x-board-mcp") ? c.json({ error: msg("err.boardDiary.appOnly") }, 403) : null);
    app.post("/api/board/diary/rec", async (c) => {
        const m = noMcp(c);
        if (m)
            return m;
        const declared = Number(c.req.header("content-length") || 0);
        const D = await import("../server/boardDiary");
        if (declared > D.DY_REC_MAX_BYTES)
            return c.json({ error: msg("err.boardDiary.recTooBig", { mb: D.DY_REC_MAX_BYTES / 1048576 }) }, 413);
        const x = await ctxOf(c);
        if (isRes(x))
            return x;
        const bytes = new Uint8Array(await c.req.arrayBuffer());
        if (bytes.length > D.DY_REC_MAX_BYTES)
            return c.json({ error: msg("err.boardDiary.recTooBig", { mb: D.DY_REC_MAX_BYTES / 1048576 }) }, 413);
        const q = (k: string) => String(c.req.query(k) || "");
        return send(c, await D.diaryRecUpload(x, { install: Number(q("install")) || 0, cat: q("cat").slice(0, 60), day: q("day").slice(0, 10), secs: Number(q("secs")) || 0, entry: q("entry").slice(0, 20) || undefined, bytes }));
    });
    app.get("/api/board/diary/rec", async (c) => {
        const m = noMcp(c);
        if (m)
            return m;
        const x = await ctxOf(c);
        if (isRes(x))
            return x;
        return (await import("../server/boardDiary")).diaryRecGet(x, String(c.req.query("t") || "").slice(0, 800));
    });
    app.post("/api/board/diary/export", async (c) => {
        const m = noMcp(c);
        if (m)
            return m;
        const x = await ctxOf(c);
        if (isRes(x))
            return x;
        return send(c, await (await import("../server/boardDiary")).diaryExportIssue(x));
    });
    app.get("/api/board/diary/export", async (c) => {
        const m = noMcp(c);
        if (m)
            return m;
        const x = await ctxOf(c);
        if (isRes(x))
            return x;
        return (await import("../server/boardDiary")).diaryExportGet(x, String(c.req.query("t") || "").slice(0, 800));
    });
}
