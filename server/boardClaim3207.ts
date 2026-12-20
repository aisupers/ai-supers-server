export const CLAIM_STALE_MS = 6 * 3600000;
export async function claimGroupTask(db: D1Database, id: number, memberId: number, now = Date.now()): Promise<{
    ok: true;
} | {
    ok: false;
    holder: number | null;
    status: string;
}> {
    const r = await db.prepare("UPDATE board_todos SET member_id = ?, status = 'doing', done_at = NULL, done_by = NULL, updated_at = ? WHERE id = ? AND channel IS NOT NULL AND status <> 'done' AND (status <> 'doing' OR member_id = ? OR updated_at < ?)").bind(memberId, now, id, memberId, now - CLAIM_STALE_MS).run();
    if (Number(r.meta?.changes))
        return { ok: true };
    const cur: any = await db.prepare("SELECT member_id, status FROM board_todos WHERE id = ?").bind(id).first();
    return { ok: false, holder: cur ? Number(cur.member_id) : null, status: String(cur?.status || "") };
}
