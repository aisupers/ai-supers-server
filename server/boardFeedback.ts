export const FB_TEXT_MAX = 2000;
export const FB_TITLE_MAX = 80;
export function cleanTitle(title: any, text: string): string {
    const t = String(title ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
    return (t || String(text || "").split("\n")[0].replace(/\s+/g, " ").trim()).slice(0, FB_TITLE_MAX);
}
export const FB_FILES_MAX = 4;
export const FB_PER_10MIN = 5;
export const FB_PER_DAY = 30;
export const FB_DEFAULT_ASSIGNEE = 10;
export type FbMeta = {
    ver?: string;
    dev?: string;
    os?: string;
    page?: string;
    ua?: string;
    lang?: string;
};
export function cleanMeta(m: any): FbMeta {
    const out: FbMeta = {};
    const s = (v: any, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
    if (!m || typeof m !== "object")
        return out;
    for (const [k, n] of [["ver", 20], ["dev", 60], ["os", 60], ["page", 120], ["ua", 300], ["lang", 12]] as const) {
        const v = s((m as any)[k], n);
        if (v)
            (out as any)[k] = v;
    }
    return out;
}
export function cleanFiles(files: any, ws: number | null | undefined): string[] {
    if (!Array.isArray(files))
        return [];
    const pre = `board/${ws ? `ws${ws}/` : ""}`;
    const re = /^board\/(ws\d+\/)?\d{4}-\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{1,5}$/i;
    return [...new Set(files.map((x) => String(x || "")).filter((k) => re.test(k) && k.startsWith(pre) && (ws ? true : !/^board\/ws\d+\//.test(k))))].slice(0, FB_FILES_MAX);
}
export function rateBlocked(last10min: number, lastDay: number): "10min" | "day" | null {
    if (last10min >= FB_PER_10MIN)
        return "10min";
    if (lastDay >= FB_PER_DAY)
        return "day";
    return null;
}
export function todoText(id: number, who: {
    name: string;
    ws?: number | null;
    wsName?: string | null;
}, text: string, max = 300): string {
    const from = who.ws ? `${who.name}（工作台 ${who.ws}${who.wsName ? ` · ${who.wsName}` : ""}）` : who.name;
    const one = text.replace(/\s+/g, " ").trim();
    const head = `【用户反馈 #${id}】${from}：`;
    return (head + one).slice(0, max);
}
export type FbRow = {
    id: number;
    title: string;
    text: string;
    files: string[];
    status: string;
    reply: string | null;
    repliedAt: number | null;
    seen: boolean;
    at: number;
};
export function rowOut(r: any): FbRow {
    let files: string[] = [];
    try {
        files = JSON.parse(String(r.files || "[]"));
    }
    catch { }
    return {
        id: Number(r.id), title: String(r.title || ""), text: String(r.text || ""), files, status: String(r.status || "new"),
        reply: r.reply == null ? null : String(r.reply), repliedAt: r.replied_at == null ? null : Number(r.replied_at),
        seen: r.replied_at == null || (r.seen_at != null && Number(r.seen_at) >= Number(r.replied_at)), at: Number(r.created_at) || 0,
    };
}
async function cfg(db: D1Database, k: string): Promise<string> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null);
    return String(r?.v ?? "");
}
export async function submitFeedback(home: D1Database, who: {
    memberId: number;
    name: string;
    ws?: number | null;
}, body: any, now = Date.now()): Promise<{
    id: number;
    todoId: number | null;
} | {
    error: string;
    status: number;
}> {
    const text = String(body?.text ?? "").trim().slice(0, FB_TEXT_MAX);
    const files = cleanFiles(body?.files, who.ws);
    const title = cleanTitle(body?.title, text);
    if (!title && !text && !files.length)
        return { error: "写一句哪里不对，或者贴一张截图", status: 400 };
    const ws = who.ws ?? null;
    const cnt: any = await home.prepare("SELECT SUM(CASE WHEN created_at > ? THEN 1 ELSE 0 END) a, COUNT(*) b FROM board_feedback WHERE ws IS ? AND member_id = ? AND created_at > ?")
        .bind(now - 10 * 60000, ws, who.memberId, now - 86400000).first();
    const blocked = rateBlocked(Number(cnt?.a) || 0, Number(cnt?.b) || 0);
    if (blocked)
        return { error: blocked === "10min" ? "发得太快了，过几分钟再发" : "今天反馈的条数到上限了，明天再发", status: 429 };
    const acc: any = await home.prepare("SELECT email FROM board_accounts WHERE workspace_id = ? AND member_id = ? LIMIT 1").bind(ws ?? 0, who.memberId).first().catch(() => null);
    const wsRow: any = ws ? await home.prepare("SELECT name, owner_email FROM board_workspaces WHERE id = ?").bind(ws).first().catch(() => null) : null;
    const meta = cleanMeta(body?.meta);
    const ins = await home.prepare("INSERT INTO board_feedback (ws, member_id, member_name, email, title, text, files, meta, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)")
        .bind(ws, who.memberId, who.name.slice(0, 60), acc?.email || null, title || null, text, JSON.stringify(files), JSON.stringify(meta), now).run();
    const id = Number(ins.meta?.last_row_id);
    let todoId: number | null = null;
    try {
        const ch = (await cfg(home, "feedback_channel")).trim();
        const assignee = Number(await cfg(home, "feedback_assignee")) || FB_DEFAULT_ASSIGNEE;
        const line = todoText(id, { name: who.name, ws, wsName: wsRow?.name || null }, (title ? `「${title}」` : "") + (text && text !== title ? text : "") || "（只有截图）") + (meta.ver ? ` · v${meta.ver}` : "") + (meta.dev ? ` · ${meta.dev}` : "");
        const r = /^c:\d+$/.test(ch)
            ? await home.prepare("INSERT INTO board_todos (member_id, text, status, sort, created_by, created_at, updated_at, channel) VALUES (?, ?, 'todo', NULL, NULL, ?, ?, ?)").bind(assignee, line, now, now, ch).run()
            : await home.prepare("INSERT INTO board_todos (member_id, text, status, sort, created_by, created_at, updated_at) VALUES (?, ?, 'todo', NULL, NULL, ?, ?)").bind(assignee, line, now, now).run();
        todoId = Number(r.meta?.last_row_id) || null;
        if (todoId)
            await home.prepare("UPDATE board_feedback SET todo_id = ? WHERE id = ?").bind(todoId, id).run();
    }
    catch (e: any) {
        console.error("[feedback] todo", e?.message || e);
    }
    return { id, todoId };
}
export async function myFeedback(home: D1Database, who: {
    memberId: number;
    ws?: number | null;
}): Promise<FbRow[]> {
    const rs = ((await home.prepare("SELECT id, title, text, files, status, reply, replied_at, seen_at, created_at FROM board_feedback WHERE ws IS ? AND member_id = ? ORDER BY id DESC LIMIT 50")
        .bind(who.ws ?? null, who.memberId).all()).results || []) as any[];
    return rs.map(rowOut);
}
export async function markSeen(home: D1Database, who: {
    memberId: number;
    ws?: number | null;
}, now = Date.now()): Promise<void> {
    await home.prepare("UPDATE board_feedback SET seen_at = ? WHERE ws IS ? AND member_id = ? AND replied_at IS NOT NULL AND (seen_at IS NULL OR seen_at < replied_at)")
        .bind(now, who.ws ?? null, who.memberId).run();
}
export async function replyFeedback(home: D1Database, id: number, reply: string, by: {
    name: string;
    memberId: number;
}, now = Date.now()): Promise<{
    ok: true;
} | {
    error: string;
    status: number;
}> {
    const text = String(reply ?? "").trim().slice(0, FB_TEXT_MAX);
    if (!text)
        return { error: "回复是空的", status: 400 };
    const r: any = await home.prepare("SELECT id, todo_id FROM board_feedback WHERE id = ?").bind(id).first();
    if (!r)
        return { error: "没有这一条反馈", status: 404 };
    await home.prepare("UPDATE board_feedback SET reply = ?, replied_by = ?, replied_at = ?, status = 'done' WHERE id = ?").bind(text, by.name, now, id).run();
    if (r.todo_id)
        await home.prepare("UPDATE board_todos SET status = 'done', note = ?, done_at = ?, done_by = ?, updated_at = ? WHERE id = ? AND status <> 'done'")
            .bind(("已回复用户：" + text).slice(0, 300), now, by.memberId, now, Number(r.todo_id)).run().catch(() => { });
    return { ok: true };
}
