export const BOARD_HOSTS = ["Mac mini", "64G", "48G"] as const;
export type BoardHost = (typeof BOARD_HOSTS)[number];
export const BOARD_HOST_PHRASE: Record<BoardHost, string> = { "Mac mini": "Mac接班", "64G": "64G接班", "48G": "云端接班" };
export const BOARD_HOST_FRESH_MS = 15 * 60000;
export const BOARD_HOST_BACK_MS = 5 * 60000;
export const BOARD_HOST_SWITCH_CH = "c:159";
export const BOARD_DUTY_HOSTS: Record<number, BoardHost[]> = { 10: ["Mac mini", "64G", "48G"], 2: ["Mac mini", "48G"] };
export const BOARD_DUTY_MEMBERS = Object.keys(BOARD_DUTY_HOSTS).map(Number);
const ready = new WeakSet<object>();
async function schema(db: D1Database) {
    if (ready.has(db as object))
        return;
    await db.prepare("CREATE TABLE IF NOT EXISTS board_host_beat (member_id INTEGER NOT NULL, host TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (member_id, host))").run();
    ready.add(db as object);
}
export function boardHostOf(v: unknown): BoardHost | null {
    const t = String(v ?? "").trim().toLowerCase().replace(/\s+/g, "");
    if (!t)
        return null;
    if (t === "macmini" || t === "mac")
        return "Mac mini";
    if (t === "64g")
        return "64G";
    if (t === "48g")
        return "48G";
    return null;
}
export function boardHostOfPhrase(text: unknown): BoardHost | null {
    const t = String(text ?? "").trim();
    for (const h of BOARD_HOSTS)
        if (t === BOARD_HOST_PHRASE[h])
            return h;
    return null;
}
export async function boardHostBeat(db: D1Database, memberId: number, hostIn: unknown, now = Date.now()): Promise<boolean> {
    const host = boardHostOf(hostIn);
    if (!host || !(memberId > 0))
        return false;
    await schema(db);
    const r: any = await db.prepare("INSERT INTO board_host_beat (member_id, host, at) VALUES (?, ?, ?) ON CONFLICT(member_id, host) DO UPDATE SET at = excluded.at WHERE board_host_beat.at < excluded.at - 60000").bind(memberId, host, now).run();
    return Number(r?.meta?.changes || 0) > 0;
}
type Duty = {
    host: BoardHost;
    at: number;
    by: string;
};
export async function boardDutyOf(db: D1Database, memberId: number): Promise<Duty | null> {
    try {
        const r: any = await db.prepare("SELECT v FROM board_config WHERE k = ?").bind("host_duty:" + memberId).first();
        if (!r)
            return null;
        const d = JSON.parse(String(r.v));
        return boardHostOf(d?.host) ? { host: boardHostOf(d.host)!, at: Number(d.at) || 0, by: String(d.by || "") } : null;
    }
    catch {
        return null;
    }
}
export async function boardDutySet(db: D1Database, memberId: number, host: BoardHost, by: string, now = Date.now()): Promise<void> {
    await db.prepare("INSERT INTO board_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind("host_duty:" + memberId, JSON.stringify({ host, at: now, by: by.slice(0, 40) })).run();
}
export async function boardHostOnRequest(db: D1Database, memberId: number, hostIn: unknown, now = Date.now()): Promise<"1" | "0" | null> {
    const host = boardHostOf(hostIn);
    if (!host)
        return null;
    await boardHostBeat(db, memberId, host, now).catch(() => false);
    if (!BOARD_DUTY_MEMBERS.includes(memberId))
        return null;
    const d = await boardDutyOf(db, memberId);
    if (!d)
        return null;
    return d.host === host ? "1" : "0";
}
export async function boardHostDuty(db: D1Database, memberId: number, hostIn: unknown, now = Date.now()): Promise<{
    duty: BoardHost | null;
    you: BoardHost | null;
    onDuty: boolean;
    since: number | null;
}> {
    const you = boardHostOf(hostIn);
    if (you)
        await boardHostBeat(db, memberId, you, now).catch(() => false);
    const d = await boardDutyOf(db, memberId);
    return { duty: d?.host ?? null, you, onDuty: !!d && !!you && d.host === you, since: d?.at ?? null };
}
export async function boardHostsView(db: D1Database, now = Date.now()): Promise<Map<number, {
    duty: BoardHost | null;
    beats: {
        host: BoardHost;
        at: number;
        fresh: boolean;
    }[];
}>> {
    const out = new Map<number, {
        duty: BoardHost | null;
        beats: {
            host: BoardHost;
            at: number;
            fresh: boolean;
        }[];
    }>();
    try {
        await schema(db);
        for (const r of (((await db.prepare("SELECT member_id, host, at FROM board_host_beat WHERE at > ? ORDER BY at DESC").bind(now - 24 * 3600e3).all()).results || []) as any[])) {
            const m = Number(r.member_id), e = out.get(m) || { duty: null, beats: [] };
            e.beats.push({ host: r.host as BoardHost, at: Number(r.at), fresh: now - Number(r.at) < BOARD_HOST_FRESH_MS });
            out.set(m, e);
        }
        for (const m of BOARD_DUTY_MEMBERS) {
            const d = await boardDutyOf(db, m);
            if (d) {
                const e = out.get(m) || { duty: null, beats: [] };
                e.duty = d.host;
                out.set(m, e);
            }
        }
    }
    catch { }
    return out;
}
export function boardHostSwitchPlan(who: {
    kind?: string;
    mcp?: boolean;
} | null, toIn: unknown): {
    ok: true;
    to: BoardHost;
    text: string;
} | {
    error: string;
} {
    if (!who || who.kind !== "boss" || who.mcp)
        return { error: "只有老板本人能切" };
    const to = boardHostOf(toIn);
    if (!to)
        return { error: "要切到哪台：Mac mini / 64G / 48G" };
    return { ok: true, to, text: BOARD_HOST_PHRASE[to] };
}
export async function boardHostFailover(db: D1Database, memberId: number, now = Date.now()): Promise<{
    from: BoardHost;
    to: BoardHost;
    text: string;
} | null> {
    const d = await boardDutyOf(db, memberId);
    if (!d)
        return null;
    if (now - d.at < BOARD_HOST_FRESH_MS)
        return null;
    await schema(db);
    const hs = BOARD_DUTY_HOSTS[memberId] || [...BOARD_HOSTS], home = hs[0];
    if (d.host !== home && d.by.startsWith("自动接班")) {
        const hb: any = await db.prepare("SELECT at FROM board_host_beat WHERE member_id = ? AND host = ?").bind(memberId, home).first();
        if (hb && now - Number(hb.at) < BOARD_HOST_BACK_MS) {
            await boardDutySet(db, memberId, home, "自动切回（" + home + " 又有心跳）", now);
            return { from: d.host, to: home, text: BOARD_HOST_PHRASE[home] };
        }
    }
    const beat: any = await db.prepare("SELECT at FROM board_host_beat WHERE member_id = ? AND host = ?").bind(memberId, d.host).first();
    if (beat && now - Number(beat.at) < BOARD_HOST_FRESH_MS)
        return null;
    const i = hs.indexOf(d.host), to = hs[(i + 1) % hs.length];
    await boardDutySet(db, memberId, to, "自动接班（" + d.host + " 15 分钟没心跳）", now);
    return { from: d.host, to, text: BOARD_HOST_PHRASE[to] };
}
