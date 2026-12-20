export const ENDED_MS = 30 * 60000;
export const ARCHIVE_MS = 7 * 86400000;
export type InboxState = "waiting" | "ai" | "ended";
export type InboxAgg = {
    last: number;
    lastAt: number;
    staff: number;
    vis: number;
    ai: number;
    q: number;
};
export function classify(a: InboxAgg, now: number): {
    state: InboxState;
    archived: boolean;
} {
    const waiting = a.q > a.staff || a.vis > Math.max(a.staff, a.ai);
    const idle = now - a.lastAt;
    return { state: waiting ? "waiting" : idle > ENDED_MS ? "ended" : "ai", archived: idle > ARCHIVE_MS };
}
export function maskEmail(e: string): string {
    const s = String(e || ""), at = s.indexOf("@");
    if (at < 1)
        return "";
    const u = s.slice(0, at);
    return (u.length <= 2 ? u[0] + "***" : u[0] + "***" + u[u.length - 1]) + s.slice(at);
}
export function pageOf(text: string): string {
    const m = /（在看：([^）]*)）/.exec(String(text || ""));
    return m ? m[1].slice(0, 120) : "";
}
export type InboxRow = {
    ch: string;
    pid: number | null;
    host: string;
    name: string;
    email: string;
    page: string;
    last: string;
    lastWho: string;
    lastAt: number;
    waitSince: number | null;
    state: InboxState;
    archived: boolean;
};
export async function inboxRows(db: D1Database, gids: number[], now = Date.now()): Promise<InboxRow[]> {
    if (!gids.length)
        return [];
    const chs = gids.map((g) => `c:${g}`);
    const out: InboxRow[] = [];
    for (let i = 0; i < chs.length; i += 40) {
        const part = chs.slice(i, i + 40), ph = part.map(() => "?").join(",");
        const agg = ((await db.prepare(`SELECT channel, MAX(id) last, MAX(created_at) lastAt,
        MAX(CASE WHEN (member_id IS NOT NULL AND (status IS NULL OR status NOT IN ('system','recalled','deleted'))) OR author LIKE '%（后台）' THEN id END) staff,
        MAX(CASE WHEN author LIKE '访客 · %' THEN id END) vis,
        MAX(CASE WHEN author = 'AI 客服' THEN id END) ai,
        MAX(CASE WHEN author = '网站客服' AND content LIKE '🔔%' THEN id END) q
      FROM board_messages WHERE channel IN (${ph}) GROUP BY channel`).bind(...part).all()).results || []) as any[];
        if (!agg.length)
            continue;
        const lastIds = agg.map((r) => Number(r.last));
        const lastRows = new Map(((await db.prepare(`SELECT id, author, content FROM board_messages WHERE id IN (${lastIds.map(() => "?").join(",")})`).bind(...lastIds).all()).results || []).map((r: any) => [Number(r.id), r]));
        const grows = ((await db.prepare(`SELECT id, name, project_id FROM board_groups WHERE id IN (${part.map(() => "?").join(",")})`).bind(...part.map((c) => Number(c.slice(2)))).all()).results || []) as any[];
        const names = new Map(grows.map((r: any) => [`c:${r.id}`, String(r.name || "")]));
        const pids = new Map(grows.map((r: any) => [`c:${r.id}`, r.project_id == null ? null : Number(r.project_id)]));
        const tgt = new Map(((await db.prepare(`SELECT k, v FROM board_config WHERE k IN (${part.map(() => "?").join(",")})`).bind(...part.map((c) => `site_chat_g_${c.slice(2)}`)).all()).results || []).map((r: any) => [`c:${String(r.k).slice(12)}`, (() => { try {
                return JSON.parse(String(r.v));
            }
            catch {
                return {};
            } })()]));
        for (const r of agg) {
            const a: InboxAgg = { last: Number(r.last) || 0, lastAt: Number(r.lastAt) || 0, staff: Number(r.staff) || 0, vis: Number(r.vis) || 0, ai: Number(r.ai) || 0, q: Number(r.q) || 0 };
            const { state, archived } = classify(a, now);
            const ch = String(r.channel);
            const pg: any = await db.prepare("SELECT content FROM board_messages WHERE channel = ? AND author = '网站客服' AND content LIKE '%（在看：%' ORDER BY id DESC LIMIT 1").bind(ch).first().catch(() => null);
            let waitSince: number | null = null;
            if (state === "waiting") {
                const w: any = a.q > a.staff
                    ? await db.prepare("SELECT MIN(created_at) t FROM board_messages WHERE channel = ? AND id > ? AND author = '网站客服' AND content LIKE '🔔%'").bind(ch, a.staff).first().catch(() => null)
                    : await db.prepare("SELECT MIN(created_at) t FROM board_messages WHERE channel = ? AND id > ? AND author LIKE '访客 · %'").bind(ch, Math.max(a.staff, a.ai)).first().catch(() => null);
                waitSince = Number(w?.t) || a.lastAt;
            }
            const L: any = lastRows.get(a.last) || {};
            const nm = String(names.get(ch) || "").replace(/^访客 · /, "");
            out.push({ ch, pid: pids.get(ch) ?? null, host: String(tgt.get(ch)?.host || "").replace(/^www\./, ""), name: nm, email: maskEmail(String(tgt.get(ch)?.email || "")), page: pageOf(String(pg?.content || "")), last: String(L.content || "").replace(/\s+/g, " ").slice(0, 140), lastWho: String(L.author || ""), lastAt: a.lastAt, waitSince, state, archived });
        }
    }
    return out.sort((x, y) => (x.state === "waiting" && y.state === "waiting" ? (x.waitSince || 0) - (y.waitSince || 0) : x.state === "waiting" ? -1 : y.state === "waiting" ? 1 : y.lastAt - x.lastAt));
}
