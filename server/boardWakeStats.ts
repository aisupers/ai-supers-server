import { bodyNoQuote } from "../shared/boardAiWatch";
export type WakeMsg = {
    id: number;
    channel: string;
    author: string;
    role: string;
    content: string;
    createdAt?: number;
    ws?: boolean;
};
export type WakeMember = {
    id: number;
    name: string;
    kind: string;
    projectId: number | null;
};
const AI_KINDS = new Set(["dev", "lead", "manager", "staff", "tester"]);
export function dmParties(ch: string): number[] | null {
    let m = /^b:(\d+)$/.exec(ch);
    if (m)
        return [Number(m[1])];
    m = /^[mx]:(\d+):(\d+)$/.exec(ch);
    if (m)
        return [Number(m[1]), Number(m[2])];
    return null;
}
export function wakeKind(x: WakeMsg, m: WakeMember, groupMembers: Map<number, Set<number>>): "dm" | "at" | "all" | null {
    if (x.role === "交流群" || x.role === "交流群官方")
        return null;
    if (x.role === "甲方" && !x.ws)
        return null;
    if (m.name === x.author)
        return null;
    const c = String(x.content || ""), qls = c.split("\n").filter((l) => l.startsWith("↩ 回复 #"));
    const dm = dmParties(x.channel);
    if (dm)
        return dm.includes(m.id) ? "dm" : null;
    const own = bodyNoQuote(c);
    const g = /^c:(\d+)$/.exec(x.channel);
    if (g && !groupMembers.get(Number(g[1]))?.has(m.id))
        return null;
    const nm = m.name.replace(/\s+/g, ""), spaced = nm.length >= 2 && [...own.matchAll(/@([^\n@]{1,40})/g)].some((x) => {
        const w = x[1].trim().split(/\s+/);
        return [1, 2, 3, 4].some((k) => k <= w.length && w.slice(0, k).join("") === nm);
    });
    if (own.includes("@" + m.name) || spaced || qls.some((l) => l.includes(" " + m.name + "：")))
        return "at";
    if (own.includes("@所有人")) {
        const inCh = x.channel === "main" ? m.projectId == null : !!g;
        if (inCh)
            return "all";
    }
    return null;
}
export function countWakes(msgs: WakeMsg[], members: WakeMember[], groupMembers: Map<number, Set<number>>): Map<number, {
    n: number;
    dm: number;
    at: number;
    all: number;
}> {
    const ais = members.filter((m) => AI_KINDS.has(m.kind));
    const out = new Map<number, {
        n: number;
        dm: number;
        at: number;
        all: number;
    }>();
    const hit = (id: number, k: "dm" | "at" | "all") => { const r = out.get(id) || { n: 0, dm: 0, at: 0, all: 0 }; r.n++; r[k]++; out.set(id, r); };
    for (const x of msgs) {
        for (const m of ais) {
            const k = wakeKind(x, m, groupMembers);
            if (k)
                hit(m.id, k);
        }
    }
    return out;
}
export function lastWakeAt(msgs: WakeMsg[], m: WakeMember, groupMembers: Map<number, Set<number>>): {
    at: number;
    id: number;
} {
    let at = 0, id = 0;
    for (const x of msgs) {
        const ts = Number(x.createdAt || 0);
        if (!ts || ts <= at)
            continue;
        if (wakeKind(x, m, groupMembers)) {
            at = ts;
            id = x.id;
        }
    }
    return { at, id };
}
export function wakeReport(counts: Map<number, {
    n: number;
    dm: number;
    at: number;
    all: number;
}>, members: WakeMember[], msgCount: number, top = 5): string {
    const name = new Map(members.map((m) => [m.id, m.name]));
    const rows = [...counts].sort((a, b) => b[1].n - a[1].n);
    const total = rows.reduce((s, [, r]) => s + r.n, 0);
    const lines = rows.slice(0, top).map(([id, r], i) => `${i + 1}. ${name.get(id) || "#" + id}：${r.n} 次（私聊 ${r.dm} · 点名 / 回复 ${r.at} · @所有人 ${r.all}）`);
    return [
        `昨天（北京时间）被叫醒最多的工位，共 ${msgCount} 条消息、${rows.length} 个 AI 被叫醒合计 ${total} 次：`,
        ...lines,
        "按条数算，是上限（监听会把连着来的几条攒成一次）。少 @、几件事攒一条发、没活的工位休眠，这个数就下来。",
    ].join("\n");
}
export async function postWakeStats(db: D1Database, now = Date.now()): Promise<"skip" | "already" | "posted"> {
    const bj = new Date(now + 8 * 3600000);
    if (bj.getUTCHours() !== 8)
        return "skip";
    const day = bj.toISOString().slice(0, 10);
    const cfg = async (k: string) => ((await db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k).first().catch(() => null)) as any)?.v ?? null;
    if ((await cfg("wake_stats_day")) === day)
        return "already";
    const end = Date.UTC(bj.getUTCFullYear(), bj.getUTCMonth(), bj.getUTCDate()) - 8 * 3600000, start = end - 86400000;
    const mx: any = await db.prepare("SELECT MAX(id) mx FROM board_messages").first();
    const lastId = Number(await cfg("wake_stats_last_id")) || Math.max(0, Number(mx?.mx || 0) - 20000);
    const msgs = ((await db.prepare("SELECT id, channel, author, role, substr(content, 1, 4000) content, created_at FROM board_messages WHERE id > ? AND created_at >= ? AND created_at < ?").bind(lastId, start, end).all()).results || []) as any[];
    const members = ((await db.prepare("SELECT id, name, kind, project_id FROM board_members WHERE status = 'active'").all()).results || []).map((r: any) => ({ id: Number(r.id), name: String(r.name), kind: String(r.kind), projectId: r.project_id == null ? null : Number(r.project_id) }));
    const gm = new Map<number, Set<number>>();
    for (const r of ((await db.prepare("SELECT group_id, member_id FROM board_group_members").all()).results || []) as any[]) {
        const s = gm.get(Number(r.group_id)) || new Set<number>();
        s.add(Number(r.member_id));
        gm.set(Number(r.group_id), s);
    }
    const counts = countWakes(msgs.map((r) => ({ id: Number(r.id), channel: String(r.channel || "main"), author: String(r.author || ""), role: String(r.role || ""), content: String(r.content || "") })), members, gm);
    await db.prepare("INSERT INTO board_messages (role, author, channel, status, member_id, content, pinned, created_at, attachments) VALUES ('研发', '系统', 'x:2:10', NULL, NULL, ?, 0, ?, NULL)")
        .bind("@秘书 " + wakeReport(counts, members, msgs.length), now).run();
    const maxId = msgs.reduce((m, r) => Math.max(m, Number(r.id)), lastId);
    await db.batch([
        db.prepare("INSERT INTO board_config (k, v) VALUES ('wake_stats_day', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(day),
        db.prepare("INSERT INTO board_config (k, v) VALUES ('wake_stats_last_id', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(maxId)),
    ]);
    return "posted";
}
