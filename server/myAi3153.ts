export type MyAiTool = "claude-code" | "codex";
export type MyAiRow = {
    id: number;
    name: string;
    alias: string;
    avatar: {
        key: string;
        type: string;
    } | null;
    asleep: boolean;
    online: boolean;
    lastSeenAt: number | null;
    tool: MyAiTool | null;
    butler: boolean;
    model: string;
    account: string;
    five: number | null;
    fiveReset: number | null;
    seven: number | null;
    sevenReset: number | null;
    usageAt: number | null;
    slot: number | null;
    slots: number | null;
    autoSwitch: boolean;
};
export const USAGE_STALE_MS = 6 * 3600000;
export const HUMAN_KINDS = ["boss", "manager", "client"];
export function maskAccount(v: unknown): string {
    const s = String(v ?? "").trim();
    if (!s || s.length > 120)
        return "";
    const m = s.match(/^([^@\s/\\]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})$/);
    if (m)
        return Array.from(m[1])[0] + "***@" + m[2].toLowerCase();
    if (/[\/\\:]/.test(s) || !/^[\p{L}\p{N}._ -]+$/u.test(s))
        return "";
    const a = Array.from(s);
    return a.length <= 2 ? a[0] + "***" : a.slice(0, 2).join("") + "***";
}
const pct = (v: unknown): number | null => { const n = Number(v); return v == null || v === "" || !Number.isFinite(n) ? null : Math.max(0, Math.min(100, Math.round(n))); };
const num = (v: unknown): number | null => { const n = Number(v); return v == null || v === "" || !Number.isFinite(n) || n <= 0 ? null : n; };
const word = (v: unknown, max = 60): string => String(v ?? "").replace(/[^\p{L}\p{N}._ \-\[\]()]/gu, "").trim().slice(0, max);
export function buildMyAi(members: any[], butlerKinds: Map<number, string>, asleep: Set<string>, now: number, switchOn: Set<number> = new Set()): MyAiRow[] {
    const rows: MyAiRow[] = [];
    const groups = new Map<string, string>();
    for (const r of members) {
        if (HUMAN_KINDS.includes(String(r.kind)))
            continue;
        let d: any = null;
        try {
            d = r.data ? JSON.parse(String(r.data)) : null;
        }
        catch {
            d = null;
        }
        const u = d && typeof d.usage === "object" && d.usage ? d.usage : null;
        const usageAt = u ? num(u.at) : null;
        const fresh = !!usageAt && now - usageAt <= USAGE_STALE_MS;
        let avatar = null;
        try {
            const x = JSON.parse(String(r.avatar || "null"));
            if (x && x.key)
                avatar = { key: String(x.key), type: String(x.type || "") };
        }
        catch { }
        const bk = butlerKinds.get(Number(r.id));
        const tool: MyAiTool | null = u && (u.tool === "claude-code" || u.tool === "codex") ? u.tool : bk === "claude-code" || bk === "codex" ? bk : !bk && d && (d.cli || d.ext) ? "claude-code" : null;
        let account = u ? maskAccount(u.account) : "";
        const five = fresh ? pct(u.five) : null, seven = fresh ? pct(u.seven) : null;
        const fiveReset = fresh ? num(u.fiveReset) : null, sevenReset = fresh ? num(u.sevenReset) : null;
        if (!account && fresh && (sevenReset || fiveReset)) {
            const k = `${sevenReset}|${fiveReset}`;
            if (!groups.has(k))
                groups.set(k, `#${groups.size + 1}`);
            account = groups.get(k)!;
        }
        rows.push({
            id: Number(r.id), name: String(r.name || ""), alias: String(r.alias || ""), avatar,
            asleep: asleep.has(String(r.name)), online: !!r.last_seen_at && now - Number(r.last_seen_at) < 5 * 60000, lastSeenAt: num(r.last_seen_at),
            tool, butler: !!bk, model: fresh && u ? word(u.model) : "", account,
            five, fiveReset, seven, sevenReset, usageAt: fresh ? usageAt : null,
            slot: fresh && Number(u.slots) >= 2 ? Math.max(1, Math.min(5, Math.floor(Number(u.slot) || 1))) : null,
            slots: fresh && Number(u.slots) >= 2 ? Math.min(5, Math.floor(Number(u.slots))) : null,
            autoSwitch: switchOn.has(Number(r.id)),
        });
    }
    return rows;
}
export function cleanButlerUsage(u: any, now: number): Record<string, unknown> | null {
    if (!u || typeof u !== "object" || Array.isArray(u))
        return null;
    const five = pct(u.five), seven = pct(u.seven);
    if (five == null && seven == null)
        return null;
    const at = num(u.at);
    return {
        tool: u.tool === "codex" ? "codex" : u.tool === "claude-code" ? "claude-code" : null,
        account: maskAccount(u.account), model: word(u.model),
        five, fiveReset: num(u.fiveReset), seven, sevenReset: num(u.sevenReset),
        at: at ? Math.min(at, now) : now,
        ...(Number(u.slots) >= 2 ? { slot: Math.max(1, Math.min(5, Math.floor(Number(u.slot) || 1))), slots: Math.min(5, Math.floor(Number(u.slots))) } : {}),
    };
}
export function visibleFor(who: {
    kind?: string;
    memberId?: number | null;
}, members: any[]): any[] {
    if (who.kind === "boss")
        return members;
    const me = Number(who.memberId);
    if (!(me > 0))
        return [];
    return members.filter((r) => Number(r.resp_member) === me || Number(r.id) === me);
}
