import * as P from "./boardPlugins";
import type { PluginCtx } from "./boardPluginApi";
import { BOARD_DUTY_HOSTS, BOARD_DUTY_MEMBERS, BOARD_HOST_FRESH_MS, boardDutySet, boardHostOf, type BoardHost } from "./boardHost6165";
const HOST_LABEL: Record<BoardHost, string> = { "Mac mini": "Mac mini", "64G": "64G", "48G": "云端" };
const ready = new WeakSet<object>();
async function schema(db: D1Database) {
    if (ready.has(db as object))
        return;
    await db.prepare("CREATE TABLE IF NOT EXISTS board_duty_log (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, from_host TEXT, to_host TEXT NOT NULL, by_member INTEGER, by_name TEXT, at INTEGER NOT NULL)").run();
    await db.prepare("CREATE INDEX IF NOT EXISTS ix_board_duty_log_at ON board_duty_log(at)").run();
    ready.add(db as object);
}
export type DutyRow = {
    member: number;
    name: string;
    duty: BoardHost | null;
    dutyLabel: string;
    since: number | null;
    by: string;
    hosts: {
        host: BoardHost;
        label: string;
        beatAt: number | null;
        fresh: boolean;
        on: boolean;
    }[];
};
export async function dutyState(db: D1Database, now = Date.now()): Promise<{
    rows: DutyRow[];
    log: {
        member: number;
        from: string;
        to: string;
        by: string;
        at: number;
    }[];
}> {
    await schema(db);
    const ids = BOARD_DUTY_MEMBERS;
    const names = new Map<number, string>();
    for (const r of (((await db.prepare(`SELECT id, name FROM board_members WHERE id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results || []) as any[]))
        names.set(Number(r.id), String(r.name || ""));
    const beats = new Map<string, number>();
    try {
        for (const r of (((await db.prepare(`SELECT member_id, host, at FROM board_host_beat WHERE member_id IN (${ids.map(() => "?").join(",")})`).bind(...ids).all()).results || []) as any[]))
            beats.set(Number(r.member_id) + "|" + String(r.host), Number(r.at));
    }
    catch { }
    const rows: DutyRow[] = [];
    for (const m of ids) {
        let d: any = null;
        try {
            const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind("host_duty:" + m).first();
            d = r ? JSON.parse(String(r.v)) : null;
        }
        catch {
            d = null;
        }
        const duty = d ? boardHostOf(d.host) : null;
        rows.push({ member: m, name: names.get(m) || "#" + m, duty, dutyLabel: duty ? HOST_LABEL[duty] : "（没设）", since: d && Number(d.at) ? Number(d.at) : null, by: d ? String(d.by || "") : "",
            hosts: (BOARD_DUTY_HOSTS[m] || []).map((h) => { const b = beats.get(m + "|" + h) ?? null; return { host: h, label: HOST_LABEL[h], beatAt: b, fresh: b != null && now - b < BOARD_HOST_FRESH_MS, on: duty === h }; }) });
    }
    const log = ((((await db.prepare("SELECT member_id, from_host, to_host, by_name, at FROM board_duty_log ORDER BY at DESC LIMIT 20").all()).results) || []) as any[]).map((r) => ({ member: Number(r.member_id), from: String(r.from_host || ""), to: String(r.to_host), by: String(r.by_name || ""), at: Number(r.at) }));
    return { rows, log };
}
export async function dutySwitch(db: D1Database, memberIn: unknown, toIn: unknown, by: {
    member: number;
    name: string;
}, now = Date.now()): Promise<{
    ok: true;
    member: number;
    from: BoardHost | null;
    to: BoardHost;
    same?: true;
} | {
    error: string;
}> {
    await schema(db);
    const m = Math.floor(Number(memberIn));
    if (!BOARD_DUTY_MEMBERS.includes(m))
        return { error: "这个人没有值班机" };
    const to = boardHostOf(toIn);
    if (!to || !(BOARD_DUTY_HOSTS[m] || []).includes(to))
        return { error: "这个人没有这台机器" };
    let from: BoardHost | null = null;
    try {
        const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind("host_duty:" + m).first();
        from = r ? boardHostOf(JSON.parse(String(r.v)).host) : null;
    }
    catch {
        from = null;
    }
    if (from === to)
        return { ok: true, member: m, from, to, same: true };
    await boardDutySet(db, m, to, (by.name || "老板") + "（值班切换插件）", now);
    await db.prepare("INSERT INTO board_duty_log (member_id, from_host, to_host, by_member, by_name, at) VALUES (?, ?, ?, ?, ?, ?)").bind(m, from, to, by.member, by.name.slice(0, 40), now).run();
    return { ok: true, member: m, from, to };
}
export async function dutyRun(c: PluginCtx, li: {
    row: any;
    m: P.PluginManifest;
    granted: string[];
}, name: string, args: unknown): Promise<unknown> {
    if (!li.m.actions.some((a) => a.name === name))
        throw new P.PluginError(`这个插件没有动作 ${name}`, 404);
    if (Number(c.ws || 0) !== 0)
        throw new P.PluginError("值班切换只在总部工作台有", 404);
    const a: any = args && typeof args === "object" && !Array.isArray(args) ? args : {};
    const human = !P.isAiKind(c.who.kind), page = human && Number((c.who as any).sessionId) > 0 && !c.mcp;
    const me = await P.memberOf(c.wdb as any, Number(c.who.memberId));
    const boss = !!me && me.status === "active" && me.kind === "boss";
    if (name === "state") {
        if (page && !boss)
            throw new P.PluginError("值班切换只给老板本人用", 403);
        return dutyState(c.wdb);
    }
    if (name === "switch") {
        if (!page || !boss)
            throw new P.PluginError("只有老板本人在 App 里能切值班机", 403);
        return dutySwitch(c.wdb, a.member, a.to, { member: Number(c.who.memberId), name: String(me?.name || c.who.name || "老板") });
    }
    throw new P.PluginError(`这个插件没有动作 ${name}`, 404);
}
