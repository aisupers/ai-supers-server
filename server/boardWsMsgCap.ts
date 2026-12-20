export const WS_MSGS_PER_DAY_DEFAULT = 5000;
export const WS_DB_CAP_MB_DEFAULT = 2048;
async function takeMsgSlots(home: D1Database, ws: number, n: number, max: number, now: number): Promise<boolean> {
    try {
        const win = Math.floor(now / 1000 / 86400), exp = (win + 1) * 86400;
        const r: any = await home.prepare("INSERT INTO board_rate (k, win, hits, exp) VALUES (?, ?, ?, ?) ON CONFLICT(k, win) DO UPDATE SET hits = hits + excluded.hits RETURNING hits")
            .bind(`wsmsgday:${ws}`, win, n, exp).first();
        const hits = Number(r?.hits);
        return Number.isFinite(hits) && hits > 0 && hits <= max;
    }
    catch {
        return false;
    }
}
export async function wsMsgGate(home: D1Database, wsDb: D1Database, ws: number, n: number, now = Date.now()): Promise<string | null> {
    try {
        const { wsLimit } = await import("./boardWsPolicy");
        const perDay = await wsLimit(home, ws, "msgs_per_day");
        if (!(await takeMsgSlots(home, ws, Math.max(1, n), perDay, now)))
            return `这个工作台今天的消息到上限了（每天 ${perDay} 条），明天自动恢复`;
        return await wsDbFull(home, wsDb, ws);
    }
    catch {
        return "消息暂时发不了，稍后再试";
    }
}
export async function wsDbFull(home: D1Database, wsDb: D1Database, ws: number): Promise<string | null> {
    try {
        const size = (wsDb as any).wsSize;
        if (typeof size !== "function")
            return null;
        const { wsLimit } = await import("./boardWsPolicy");
        const capMb = await wsLimit(home, ws, "db_mb");
        const bytes = Number(await size());
        if (!Number.isFinite(bytes) || bytes > capMb * 1024 * 1024)
            return `这个工作台的聊天记录存满了（上限 ${capMb >= 1024 ? (capMb / 1024).toFixed(1) + " GB" : capMb + " MB"}），请联系我们处理`;
        return null;
    }
    catch {
        return "工作台的库暂时查不了大小，稍后再试";
    }
}
