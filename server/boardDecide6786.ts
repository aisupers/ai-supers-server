export const DECIDE_SUMMARY_MAX = 120;
export const DECIDE_STATUS = ["pending", "approved", "rejected", "commented", "replied"] as const;
export type DecideStatus = (typeof DECIDE_STATUS)[number];
export type DecideRow = {
    id: number;
    channel: string;
    msg_id: number;
    from_member: number | null;
    from_name: string;
    summary: string;
    status: DecideStatus;
    note: string | null;
    reply_id: number | null;
    created_at: number;
    decided_at: number | null;
};
export async function decideSchema(db: D1Database): Promise<void> {
    await db.prepare("CREATE TABLE IF NOT EXISTS board_decide (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, msg_id INTEGER NOT NULL, from_member INTEGER, from_name TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', note TEXT, reply_id INTEGER, created_at INTEGER NOT NULL, decided_at INTEGER)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS idx_board_decide_status ON board_decide (status, created_at)").run();
    await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_board_decide_msg ON board_decide (msg_id)").run();
}
export function cleanDecide(v: unknown): string | null {
    if (typeof v !== "string")
        return null;
    const s = v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, DECIDE_SUMMARY_MAX);
    return s || null;
}
export async function decideAdd(db: D1Database, who: {
    memberId?: number | null;
    name: string;
    kind?: string;
}, channel: string, msgId: number, summary: string, now = Date.now()): Promise<number | null> {
    if (!msgId || !summary || who.kind === "boss")
        return null;
    await decideSchema(db);
    const r: any = await db.prepare("INSERT OR IGNORE INTO board_decide (channel, msg_id, from_member, from_name, summary, status, created_at) VALUES (?, ?, ?, ?, ?, 'pending', ?)")
        .bind(channel, msgId, who.memberId ?? null, String(who.name || ""), summary, now).run();
    if (!Number(r?.meta?.changes || 0))
        return null;
    return Number(r?.meta?.last_row_id || 0) || null;
}
export async function decideCount(db: D1Database): Promise<number> {
    try {
        const r: any = await db.prepare("SELECT COUNT(*) n FROM board_decide WHERE status = 'pending'").first();
        return Number(r?.n || 0);
    }
    catch {
        return 0;
    }
}
export async function decideList(db: D1Database): Promise<{
    pending: DecideRow[];
    done: DecideRow[];
}> {
    await decideSchema(db);
    const p: any = await db.prepare("SELECT * FROM board_decide WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100").all();
    const d: any = await db.prepare("SELECT * FROM board_decide WHERE status <> 'pending' ORDER BY decided_at DESC LIMIT 20").all();
    return { pending: (p.results || []) as DecideRow[], done: (d.results || []) as DecideRow[] };
}
export async function decideAct(db: D1Database, id: number, action: string, note: string, replyId: number | null, now = Date.now()): Promise<{
    ok: true;
    row: DecideRow;
} | {
    ok: false;
    error: string;
    status: number;
}> {
    const st = action === "approve" ? "approved" : action === "reject" ? "rejected" : action === "comment" ? "commented" : "";
    if (!st)
        return { ok: false, error: "不认识的操作", status: 400 };
    const n = String(note || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, 2000);
    if (st === "commented" && !n)
        return { ok: false, error: "写意见要写点内容", status: 400 };
    await decideSchema(db);
    const row: any = await db.prepare("SELECT * FROM board_decide WHERE id = ?").bind(id).first();
    if (!row)
        return { ok: false, error: "没有这一条", status: 404 };
    if (row.status !== "pending")
        return { ok: false, error: "这一条已经定过了", status: 409 };
    await db.prepare("UPDATE board_decide SET status = ?, note = ?, reply_id = ?, decided_at = ? WHERE id = ? AND status = 'pending'").bind(st, n || null, replyId || null, now, id).run();
    return { ok: true, row: { ...row, status: st, note: n || null, reply_id: replyId || null, decided_at: now } };
}
export function decideReplyText(row: {
    msg_id: number;
    from_name: string;
    summary: string;
}, action: string, note: string): string {
    const head = `↩ 回复 #${row.msg_id} ${row.from_name}：${row.summary}`;
    const verdict = action === "approve" ? "✅ 通过" : action === "reject" ? "❌ 打回" : "💬 意见";
    const n = String(note || "").trim();
    return `${head}\n${verdict}${n ? "：" + n : ""}`;
}
export async function decideClose(db: D1Database, key: {
    id?: number | null;
    msgId?: number | null;
}, by: {
    memberId?: number | null;
    kind?: string;
}, replyId: number | null, now = Date.now()): Promise<{
    ok: true;
    row: DecideRow;
} | {
    ok: false;
    error: string;
    status: number;
}> {
    await decideSchema(db);
    const id = Number(key.id || 0), mid = Number(key.msgId || 0);
    if (!(id > 0) && !(mid > 0))
        return { ok: false, error: "要给清单号或原消息号", status: 400 };
    const row: any = await db.prepare(id > 0 ? "SELECT * FROM board_decide WHERE id = ?" : "SELECT * FROM board_decide WHERE msg_id = ?").bind(id > 0 ? id : mid).first();
    if (!row)
        return { ok: false, error: "没有这一条", status: 404 };
    if (by.kind !== "boss" && (by.memberId == null || Number(row.from_member) !== Number(by.memberId)))
        return { ok: false, error: "只有提这一条的人或老板能关", status: 403 };
    if (row.status !== "pending")
        return { ok: false, error: "这一条已经定过了", status: 409 };
    const r: any = await db.prepare("UPDATE board_decide SET status = 'replied', note = ?, reply_id = ?, decided_at = ? WHERE id = ? AND status = 'pending'").bind("已在群里回复", replyId || null, now, row.id).run();
    if (!Number(r?.meta?.changes || 0))
        return { ok: false, error: "这一条已经定过了", status: 409 };
    return { ok: true, row: { ...row, status: "replied", note: "已在群里回复", reply_id: replyId || null, decided_at: now } };
}
export function decideQuotedId(content: unknown): number | null {
    const m = /^↩ 回复 #(\d+) /.exec(String(content ?? ""));
    return m ? Number(m[1]) || null : null;
}
