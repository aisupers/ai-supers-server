const done = new WeakSet<object>();
async function schema(db: D1Database): Promise<void> {
    if (done.has(db as object))
        return;
    await db.prepare("CREATE TABLE IF NOT EXISTS board_send_cid (member_id INTEGER NOT NULL, cid TEXT NOT NULL, msg_id INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (member_id, cid))").run();
    done.add(db as object);
}
export async function cidClaim(db: D1Database, memberId: number, cid: string, now = Date.now()): Promise<{
    msgId: number;
} | null> {
    await schema(db);
    const r: any = await db.prepare("INSERT OR IGNORE INTO board_send_cid (member_id, cid, msg_id, at) VALUES (?, ?, 0, ?)").bind(memberId, cid, now).run();
    if (Number(r?.meta?.changes) === 1) {
        if (Math.random() < 0.01)
            await db.prepare("DELETE FROM board_send_cid WHERE at < ?").bind(now - 7 * 86400000).run().catch(() => { });
        return null;
    }
    const h: any = await db.prepare("SELECT msg_id FROM board_send_cid WHERE member_id = ? AND cid = ?").bind(memberId, cid).first();
    return { msgId: Number(h?.msg_id || 0) };
}
export async function cidDone(db: D1Database, memberId: number, cid: string, msgId: number): Promise<void> {
    await db.prepare("UPDATE board_send_cid SET msg_id = ? WHERE member_id = ? AND cid = ?").bind(msgId, memberId, cid).run();
}
