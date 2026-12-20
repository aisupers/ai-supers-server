export type HeadAsk = {
    ch: string;
    cut: number;
    quiet: boolean;
};
export type HeadRow = {
    id: number;
    author: string | null;
    role: string | null;
    member_id: number | null;
    status: string | null;
    content: string | null;
    attachments: string | null;
    created_at: number | null;
};
export const HEADS_CHUNK = 200;
export const HEADS_SQL = "SELECT CAST(c.key AS INTEGER) i, m.id, m.author, m.role, m.member_id, m.status, m.content, m.attachments, m.created_at " +
    "FROM json_each(?) c JOIN board_messages m ON m.id = (" +
    "SELECT x.id FROM board_messages x WHERE x.channel = json_extract(c.value, '$[0]') " +
    "AND (json_extract(c.value, '$[1]') = 0 OR x.created_at >= json_extract(c.value, '$[1]')) " +
    "AND (json_extract(c.value, '$[2]') = 0 OR COALESCE(x.status, '') != 'system') " +
    "ORDER BY x.id DESC LIMIT 1)";
export function headOldSql(a: HeadAsk): string {
    const cut = Math.floor(Number(a.cut) || 0);
    return `SELECT id, author, role, member_id, status, content, attachments, created_at FROM board_messages WHERE channel = ?${cut ? " AND created_at >= " + cut : ""}${a.quiet ? " AND COALESCE(status, '') != 'system'" : ""} ORDER BY id DESC LIMIT 1`;
}
async function headsOld(db: D1Database, asks: HeadAsk[]): Promise<Array<HeadRow | null>> {
    const rs: any[] = await db.batch(asks.map((a) => db.prepare(headOldSql(a)).bind(a.ch)));
    return asks.map((_, i) => (rs[i]?.results?.[0] as HeadRow) || null);
}
export async function lastPerChannel(db: D1Database, asks: HeadAsk[]): Promise<Array<HeadRow | null>> {
    if (!asks.length)
        return [];
    const chunks: HeadAsk[][] = [];
    for (let i = 0; i < asks.length; i += HEADS_CHUNK)
        chunks.push(asks.slice(i, i + HEADS_CHUNK));
    let rs: any[];
    try {
        rs = await db.batch(chunks.map((ch) => db.prepare(HEADS_SQL).bind(JSON.stringify(ch.map((a) => [String(a.ch), Math.floor(Number(a.cut) || 0), a.quiet ? 1 : 0])))));
    }
    catch (e: any) {
        console.error("[heads 2992] 合并查询失败，退回逐窗口", e?.message || e);
        return headsOld(db, asks);
    }
    const out: Array<HeadRow | null> = asks.map(() => null);
    chunks.forEach((_, ci) => {
        for (const r of (rs[ci]?.results || []) as any[]) {
            const i = ci * HEADS_CHUNK + Number(r.i);
            if (i >= 0 && i < out.length) {
                const { i: _x, ...row } = r;
                out[i] = row as HeadRow;
            }
        }
    });
    return out;
}
