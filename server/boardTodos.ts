import type { BoardWho } from "./board";
export type TodoStatus = "todo" | "doing" | "blocked" | "done";
export const TODO_STATUSES: TodoStatus[] = ["todo", "doing", "blocked", "done"];
export const TODO_TEXT_MAX = 300;
export const TODO_NOTE_MAX = 500;
export type TodoMember = {
    id: number;
    kind: string;
    projectId: number | null;
};
export function canViewTodos(who: BoardWho, m: TodoMember): boolean {
    if (who.memberId == null)
        return false;
    if (m.id === who.memberId)
        return true;
    if (who.kind === "boss" || who.observer)
        return true;
    if (who.kind === "manager")
        return !!m.projectId && (who.managed?.projects || []).includes(Number(m.projectId));
    if (who.kind === "lead")
        return m.kind === "tester";
    if (who.kind === "dev") {
        if (m.kind === "client")
            return false;
        if (who.crossProject)
            return true;
        return (m.projectId ?? null) === (who.projectId ?? null);
    }
    return false;
}
export const SEC_TO_BOSS = { from: 10, to: 1 } as const;
export function secOnBoss(who: BoardWho, m: TodoMember): boolean {
    return !(who as any).ws && who.memberId === SEC_TO_BOSS.from && m.id === SEC_TO_BOSS.to;
}
export function canEditTodosOf(who: BoardWho, m: TodoMember): boolean {
    if (who.memberId == null)
        return false;
    if (m.id === who.memberId)
        return true;
    if (who.kind === "boss")
        return true;
    if (secOnBoss(who, m))
        return true;
    if (who.kind === "manager")
        return !!m.projectId && (who.managed?.projects || []).includes(Number(m.projectId));
    if (who.kind === "lead")
        return m.kind === "tester";
    return false;
}
export function normStatus(s: unknown): TodoStatus | null {
    const v = String(s || "").trim();
    return (TODO_STATUSES as string[]).includes(v) ? (v as TodoStatus) : null;
}
export function demoteOtherDoing(list: Array<{
    id: number;
    status: string;
}>, doingId: number): number[] {
    return list.filter((t) => t.status === "doing" && t.id !== doingId).map((t) => t.id);
}
export function moveTodo(list: Array<{
    id: number;
    status: string;
    sort: number | null;
}>, id: number, dir: -1 | 1): Array<{
    id: number;
    sort: number;
}> {
    const open = list.filter((t) => t.status !== "done")
        .map((t, i) => ({ ...t, sort: t.sort == null ? i : t.sort }))
        .sort((a, b) => a.sort - b.sort || a.id - b.id);
    const i = open.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= open.length)
        return [];
    const order = open.map((t) => t.id);
    [order[i], order[j]] = [order[j], order[i]];
    return order.map((tid, k) => ({ id: tid, sort: k }));
}
export function staleRemindTarget(t: {
    name: string | null;
    status: string | null;
    creatorName: string | null;
    creatorStatus: string | null;
    secName: string | null;
    secStatus: string | null;
}, offDuty: Set<string>): {
    to: string | null;
    ownerAway: boolean;
} {
    const onDuty = (n: string | null, st: string | null) => !!n && st !== "disabled" && st !== "revoked" && !offDuty.has(n);
    if (onDuty(t.name, t.status))
        return { to: t.name, ownerAway: false };
    if (onDuty(t.creatorName, t.creatorStatus))
        return { to: t.creatorName, ownerAway: true };
    if (onDuty(t.secName, t.secStatus))
        return { to: t.secName, ownerAway: true };
    return { to: null, ownerAway: true };
}
export async function remindStaleGroupTasks(db: D1Database, now = Date.now()): Promise<number> {
    const cut = now - 3 * 86400000;
    const rows = ((await db.prepare(`SELECT t.id, t.channel, t.text, t.member_id, m.name, m.status, c.name creator_name, c.status creator_status
     FROM board_todos t LEFT JOIN board_members m ON m.id = t.member_id LEFT JOIN board_members c ON c.id = t.created_by
     WHERE t.channel IS NOT NULL AND t.status <> 'done' AND t.updated_at < ? AND (t.reminded_at IS NULL OR t.reminded_at < ?) LIMIT 20`).bind(cut, cut).all()).results || []) as any[];
    if (!rows.length)
        return 0;
    const { parseOffDuty } = await import("./boardWatchdog");
    const off: any = await db.prepare("SELECT v FROM board_config WHERE k = 'board_watchdog_offduty'").first().catch(() => null);
    const offDuty = parseOffDuty(String(off?.v || ""));
    const { VOICE_SECRETARY_ID } = await import("./boardVoiceCall");
    const sec: any = await db.prepare("SELECT name, status FROM board_members WHERE id = ? LIMIT 1").bind(VOICE_SECRETARY_ID).first().catch(() => null);
    for (const r of rows) {
        const { to, ownerAway } = staleRemindTarget({ name: r.name ?? null, status: r.status ?? null, creatorName: r.creator_name ?? null, creatorStatus: r.creator_status ?? null, secName: sec?.name ?? null, secStatus: sec?.status ?? null }, offDuty);
        const task = `任务「${String(r.text).slice(0, 60)}」`;
        const content = !ownerAway
            ? `⏰ @${to} ${task}3 天没动了：还做吗？做完就勾掉，卡住就标「卡住」写原因，不做了就删掉。`
            : `⏰ ${to ? "@" + to + " " : ""}${task}3 天没动了，${r.name || "主人"}不在岗（休眠 / 停用）：换人做、先放着，还是删掉？`;
        await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)")
            .bind("研发", "系统", String(r.channel), null, null, content, now, null).run();
        await db.prepare("UPDATE board_todos SET reminded_at = ? WHERE id = ?").bind(now, r.id).run();
    }
    return rows.length;
}
