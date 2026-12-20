import type { Hono } from "hono";
import { msg } from "../server/messages";
type Deps = {
    boardGuard: (c: any) => Promise<any>;
    boardAuth: (c: any, g: any, body?: any) => Promise<any>;
    plgAllowed: (c: any, g: any, who: any) => Promise<boolean>;
};
export function registerBoardCover(app: Hono<any>, d: Deps) {
    async function ctxOf(c: any): Promise<import("../server/boardCover").CoverRouteCtx | Response> {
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
    const noMcp = (c: any) => (c.req.header("x-board-mcp") ? c.json({ error: msg("err.boardDiary.appOnly") }, 403) : null);
    app.post("/api/board/cover/upload", async (c) => {
        const m = noMcp(c);
        if (m)
            return m;
        const C = await import("../server/boardCover");
        if (Number(c.req.header("content-length") || 0) > C.COVER_MAX_IMG_BYTES)
            return c.json({ error: msg("err.cover.imgTooBig") }, 413);
        const x = await ctxOf(c);
        if (isRes(x))
            return x;
        const bytes = new Uint8Array(await c.req.arrayBuffer());
        if (bytes.length > C.COVER_MAX_IMG_BYTES)
            return c.json({ error: msg("err.cover.imgTooBig") }, 413);
        const q = (k: string) => String(c.req.query(k) || "");
        const r = await C.coverUpload(x, { install: Number(q("install")) || 0, job: q("job").slice(0, 20), ratio: q("ratio").slice(0, 8), bytes });
        return c.json(r.body, r.status as any, { "Cache-Control": "no-store" });
    });
    app.get("/api/board/cover/file", async (c) => {
        const m = noMcp(c);
        if (m)
            return m;
        const x = await ctxOf(c);
        if (isRes(x))
            return x;
        const q = (k: string) => String(c.req.query(k) || "");
        return (await import("../server/boardCover")).coverFileGet(x, { install: Number(q("install")) || 0, job: q("job").slice(0, 20), slot: q("slot").slice(0, 8) });
    });
}
