import { parseAdminAllow, adminAudit, type AdminWho } from "./boardAdmin";
export const RELEASE_FRESH_MS = 10 * 60000;
export const RELEASE_MIN_SOAK_MS = 72 * 3600000;
export async function releaseApprover(db: D1Database, who: AdminWho): Promise<boolean> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'release_approvers'").first().catch(() => null);
    const a = parseAdminAllow(r?.v);
    return a.ids.has(who.uid) || a.emails.has(String(who.email || "").toLowerCase());
}
export async function listReleases(db: D1Database, limit = 12): Promise<any[]> {
    const r: any = await db.prepare("SELECT id, cand_id, commit_sha, prod_id, checklist, status, created_at, approved_by, approved_at, urgent, reason, note, done_at, result FROM release_week ORDER BY id DESC LIMIT ?")
        .bind(limit).all().catch(() => ({ results: [] }));
    return r.results || [];
}
export type ApproveResult = {
    ok: true;
    urgent: boolean;
} | {
    ok: false;
    status: number;
    error: string;
};
export async function approveRelease(db: D1Database, who: AdminWho & {
    loginAt?: number;
}, body: any, now = Date.now()): Promise<ApproveResult> {
    if (!(await releaseApprover(db, who)))
        return { ok: false, status: 403, error: "你不在放行名单里" };
    if (!who.loginAt || now - who.loginAt > RELEASE_FRESH_MS)
        return { ok: false, status: 403, error: "放行要刚输过验证码：请退出、重新登录（10 分钟内）再点" };
    const id = Number(body?.id);
    if (!Number.isInteger(id) || id <= 0)
        return { ok: false, status: 400, error: "缺候选编号" };
    const row: any = await db.prepare("SELECT id, cand_id, status, created_at FROM release_week WHERE id = ?").bind(id).first().catch(() => null);
    if (!row)
        return { ok: false, status: 404, error: "没有这个候选" };
    if (row.status !== "candidate")
        return { ok: false, status: 409, error: "这个候选现在是「" + row.status + "」，不能放行" };
    if (String(body?.cand || "") !== String(row.cand_id))
        return { ok: false, status: 409, error: "候选版本对不上（页面旧了？刷新再看）" };
    const urgent = now - Number(row.created_at) < RELEASE_MIN_SOAK_MS;
    const reason = String(body?.reason || "").trim().slice(0, 500), note = String(body?.note || "").trim().slice(0, 500);
    if (urgent && reason.length < 4)
        return { ok: false, status: 400, error: "候选挂出来不满 72 小时，算紧急放行，要写原因" };
    try {
        await adminAudit(db, who, urgent ? "release_urgent" : "release_approve", `release:${id}:${row.cand_id}`, { status: "candidate" }, { status: "approved", urgent, reason, note });
    }
    catch {
        return { ok: false, status: 500, error: "操作记录写不进去，没放行" };
    }
    const u = await db.prepare("UPDATE release_week SET status = 'approved', approved_by = ?, approved_at = ?, urgent = ?, reason = ?, note = ? WHERE id = ? AND status = 'candidate'")
        .bind(who.email, now, urgent ? 1 : 0, reason || null, note || null, id).run();
    if (!u.meta?.changes)
        return { ok: false, status: 409, error: "别人刚处理过这个候选，刷新再看" };
    return { ok: true, urgent };
}
