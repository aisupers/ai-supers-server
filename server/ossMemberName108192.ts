import { isReservedBoardName } from "./boardWorkspace";
export function cleanProfileName(raw: unknown): string {
    return String(raw ?? "").replace(/[\n@（）()<>"'`]/g, " ").replace(/\s+/g, " ").trim().slice(0, 16);
}
export async function applyProfileName(db: D1Database, memberId: number, rawName: unknown): Promise<string | null> {
    const base = cleanProfileName(rawName);
    if (!base || !(memberId > 0))
        return null;
    const m: any = await db.prepare("SELECT name FROM board_members WHERE id = ? AND status = 'active' AND kind = 'client'").bind(memberId).first().catch(() => null);
    if (!m || String(m.name) === base)
        return null;
    for (let k = 0; k < 20; k++) {
        const cand = k ? `${base}${k + 1}` : base;
        if (cand === String(m.name))
            return null;
        if (isReservedBoardName(cand))
            continue;
        const same: any = await db.prepare("SELECT id, status FROM board_members WHERE name = ?").bind(cand).first().catch(() => null);
        if (same && same.status === "active")
            continue;
        if (same)
            await db.prepare("UPDATE board_members SET name = name || '·已移除' || id WHERE id = ? AND status <> 'active'").bind(Number(same.id)).run();
        const u: any = await db.prepare("UPDATE board_members SET name = ? WHERE id = ? AND status = 'active' AND kind = 'client'").bind(cand, memberId).run().catch(() => null);
        return Number(u?.meta?.changes || 0) === 1 ? cand : null;
    }
    return null;
}
