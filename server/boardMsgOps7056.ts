import { canSee, canSeeMsg, historyCutoff, type BoardWho } from "./board";
export const SEARCH_SCAN = 5000;
export const SEARCH_MAX = 50;
export const MENTION_ALL = 0;
export async function searchMessages(db: D1Database, who: BoardWho, channelIn: unknown, qIn: unknown, limitIn: unknown): Promise<{
    results: any[];
} | {
    error: string;
    status: number;
}> {
    const channel = String(channelIn ?? "").trim(), q = String(qIn ?? "").trim();
    if (!channel)
        return { error: "channel 必填（只在一个窗口里搜）", status: 400 };
    if (!q || q.length > 100)
        return { error: "搜什么？1–100 个字", status: 400 };
    if (!canSee(who, channel))
        return { error: "你看不到这个窗口", status: 403 };
    const cut = await historyCutoff(db, who, channel);
    const limit = Math.max(1, Math.min(SEARCH_MAX, Math.floor(Number(limitIn) || 20)));
    const like = `%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
    const rs = (((await db.prepare(`SELECT id, author, content, created_at FROM board_messages WHERE id IN (SELECT id FROM board_messages WHERE channel = ? ORDER BY id DESC LIMIT ${SEARCH_SCAN})
     AND content LIKE ? ESCAPE '\\' AND (status IS NULL OR status NOT IN ('recalled', 'deleted')) AND created_at >= ? ORDER BY id DESC LIMIT ?`).bind(channel, like, cut || 0, limit).all()).results) || []) as any[];
    return { results: rs.map((r) => ({ id: Number(r.id), author: String(r.author || ""), content: String(r.content || "").slice(0, 500), created_at: Number(r.created_at) })) };
}
export async function msgWhere(db: D1Database, who: BoardWho, idIn: unknown): Promise<{
    id: number;
    channel: string;
} | null> {
    const id = Math.floor(Number(idIn));
    if (!Number.isSafeInteger(id) || id <= 0)
        return null;
    const row: any = await db.prepare("SELECT id, channel, status, created_at FROM board_messages WHERE id = ?").bind(id).first().catch(() => null);
    if (!row || row.status === "recalled" || row.status === "deleted")
        return null;
    if (!(await canSeeMsg(db, who, row)))
        return null;
    return { id, channel: String(row.channel || "main") };
}
export async function mentionSchema(db: D1Database) {
    await db.prepare("CREATE TABLE IF NOT EXISTS board_message_mentions (message_id INTEGER NOT NULL, member_id INTEGER NOT NULL, channel TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (message_id, member_id))").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_board_msg_mentions_member ON board_message_mentions(member_id, created_at)").run();
}
export function parseMentions(content: string, members: {
    id: number;
    name: string;
}[]): number[] {
    let s = String(content || "");
    if (!s.includes("@"))
        return [];
    const out = new Set<number>();
    if (/@(所有人|all|everyone)(?![\w一-鿿])/i.test(s))
        out.add(MENTION_ALL);
    for (const m of [...members].filter((x) => x.name).sort((a, b) => b.name.length - a.name.length)) {
        const at = "@" + m.name;
        if (s.includes(at)) {
            out.add(Number(m.id));
            s = s.split(at).join(" ");
        }
    }
    return [...out];
}
export async function recordMentions(db: D1Database, ids: number[], channels: string[], content: string, authorId: number | null | undefined, now = Date.now()) {
    if (!String(content || "").includes("@") || !ids.length)
        return;
    const members = (((await db.prepare("SELECT id, name FROM board_members WHERE status = 'active'").all()).results) || []) as any[];
    const who = parseMentions(content, members.map((m) => ({ id: Number(m.id), name: String(m.name || "") }))).filter((id) => id !== authorId);
    if (!who.length)
        return;
    await mentionSchema(db);
    const st = db.prepare("INSERT OR IGNORE INTO board_message_mentions (message_id, member_id, channel, created_at) VALUES (?, ?, ?, ?)");
    await db.batch(ids.flatMap((id, i) => who.map((m) => st.bind(id, m, channels[i] ?? channels[0], now))));
}
export async function listMentions(db: D1Database, who: BoardWho, limitIn: unknown) {
    if (who.memberId == null)
        return [];
    const limit = Math.max(1, Math.min(50, Math.floor(Number(limitIn) || 20)));
    let rs: any[] = [];
    try {
        rs = (((await db.prepare("SELECT m.message_id, m.channel, m.created_at, m.member_id, b.author, b.content, b.status, b.member_id author_id FROM board_message_mentions m JOIN board_messages b ON b.id = m.message_id WHERE m.member_id IN (?, 0) ORDER BY m.created_at DESC LIMIT 200").bind(who.memberId).all()).results) || []) as any[];
    }
    catch {
        return [];
    }
    const out = [];
    for (const r of rs) {
        if (out.length >= limit)
            break;
        if (r.status === "recalled" || r.status === "deleted" || Number(r.author_id) === who.memberId)
            continue;
        if (!(await canSeeMsg(db, who, { channel: r.channel, created_at: r.created_at })))
            continue;
        out.push({ id: Number(r.message_id), channel: String(r.channel), author: String(r.author || ""), content: String(r.content || "").slice(0, 300), created_at: Number(r.created_at), all: Number(r.member_id) === MENTION_ALL });
    }
    return out;
}
