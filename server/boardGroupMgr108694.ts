import { canSee, customChannel, mgrProjectId, type BoardWho } from "./board";
export const GROUP_MGR_KEYS = ["action", "groupId", "name", "memberIds", "key"];
export async function groupManagersOf(db: D1Database): Promise<number[]> {
    try {
        const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'group_managers'").first();
        const v = JSON.parse(String(r?.v || "[]"));
        return Array.isArray(v) ? v.map(Number).filter((x) => Number.isInteger(x) && x > 0) : [];
    }
    catch {
        return [];
    }
}
export async function groupMgrOk(db: D1Database, who: BoardWho, b: any, ctx: {
    ws: number;
    viaPlugin: boolean;
}): Promise<boolean> {
    try {
        if (ctx.ws || who.ws || ctx.viaPlugin || who.memberId == null)
            return false;
        if (["boss", "manager", "client", "legacy"].includes(String(who.kind)))
            return false;
        if (String(b?.action || "") !== "update")
            return false;
        const keys = Object.keys(b || {});
        if (!keys.every((k) => GROUP_MGR_KEYS.includes(k)))
            return false;
        if (b.name === undefined && b.memberIds === undefined)
            return false;
        if (b.memberIds !== undefined && !Array.isArray(b.memberIds))
            return false;
        if (!(await groupManagersOf(db)).includes(Number(who.memberId)))
            return false;
        const gid = Number(b.groupId);
        if (!Number.isInteger(gid) || gid <= 0)
            return false;
        const grp: any = await db.prepare("SELECT id, project_id FROM board_groups WHERE id = ? AND status = 'active'").bind(gid).first();
        if (!grp)
            return false;
        const mp = await mgrProjectId(db);
        if (mp && Number(grp.project_id) === mp)
            return false;
        if (!canSee(who, customChannel(gid)))
            return false;
        const inG: any = await db.prepare("SELECT 1 FROM board_group_members WHERE group_id = ? AND member_id = ?").bind(gid, Number(who.memberId)).first();
        return !!inG;
    }
    catch {
        return false;
    }
}
export async function groupMgrAudit(db: D1Database, who: BoardWho, b: any, cur: {
    name: string;
    members: Array<{
        id: number;
    }>;
}, now = Date.now()): Promise<void> {
    const after: any = {};
    if (b.name !== undefined)
        after.name = String(b.name ?? "").slice(0, 60);
    if (b.memberIds !== undefined)
        after.memberIds = (b.memberIds as any[]).map(Number).slice(0, 60);
    await db.prepare("INSERT INTO board_admin_audit (at, uid, email, action, target, before_json, after_json) VALUES (?, ?, ?, 'group_manager_update', ?, ?, ?)")
        .bind(now, Number(who.memberId), String(who.name || ""), `group:${Number(b.groupId)}`, JSON.stringify({ name: cur.name, members: cur.members.map((m) => Number(m.id)) }), JSON.stringify(after)).run();
}
