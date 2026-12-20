export const SEEN_HELD_SHOW = 8;
export function seenApplies(who: {
    kind?: string;
    memberId?: number | null;
}, targets: string[], seen: unknown, plgVia: unknown): number | null {
    const s = Number(seen);
    if (!Number.isFinite(s) || s <= 0 || plgVia)
        return null;
    if (who.kind !== "dev" || who.memberId == null)
        return null;
    if (targets.length !== 1 || !(targets[0] === "main" || /^c:\d+$/.test(targets[0])))
        return null;
    return Math.floor(s);
}
export const NEWER_BY_OTHERS = "channel = ? AND id > ? AND COALESCE(member_id, -1) <> ? AND COALESCE(status, '') NOT IN ('system', 'recalled', 'deleted')";
export function isAllCall(content: string): boolean {
    const own = String(content || "").split("\n").filter((l) => !l.startsWith("↩ 回复 #")).join("\n");
    return own.includes("@所有人");
}
