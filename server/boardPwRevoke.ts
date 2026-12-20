import { wsDb } from "./boardWorkspace";
export type PwKeep = {
    ws: number;
    sid: number;
} | null;
export function parseKeep(v: unknown): PwKeep {
    const m = /^([0-9]{1,9}):([0-9]{1,12})$/.exec(String(v ?? "").trim());
    if (!m)
        return null;
    const sid = Number(m[2]);
    return sid > 0 ? { ws: Number(m[1]), sid } : null;
}
async function revokeIn(db: D1Database, memberId: number, keepSid: number, now: number): Promise<number> {
    const r: any = await db.prepare("UPDATE board_sessions SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL AND id <> ?").bind(now, memberId, keepSid).run();
    return Number(r?.meta?.changes || 0);
}
export async function revokeAppSessionsByEmail(env: any, home: D1Database, email: string, keep: PwKeep, now = Date.now()): Promise<{
    sessions: number;
    members: string[];
}> {
    const e = String(email || "").trim().toLowerCase();
    const out = { sessions: 0, members: [] as string[] };
    if (!e || !e.includes("@"))
        return out;
    const internal = await home.prepare("SELECT DISTINCT member_id FROM board_internal_links WHERE lower(email) = ?").bind(e).all<any>().catch(() => ({ results: [] as any[] }));
    for (const r of internal.results || []) {
        const mid = Number(r.member_id);
        if (!mid)
            continue;
        out.sessions += await revokeIn(home, mid, keep && keep.ws === 0 ? keep.sid : 0, now);
        out.members.push(`0:${mid}`);
    }
    const accts = await home.prepare("SELECT DISTINCT workspace_id, member_id FROM board_accounts WHERE lower(email) = ? AND workspace_id IS NOT NULL AND member_id IS NOT NULL").bind(e).all<any>().catch(() => ({ results: [] as any[] }));
    for (const r of accts.results || []) {
        const ws = Number(r.workspace_id), mid = Number(r.member_id);
        if (!ws || !mid)
            continue;
        const db = await wsDb(env, home, ws).catch(() => null);
        if (!db)
            continue;
        out.sessions += await revokeIn(db, mid, keep && keep.ws === ws ? keep.sid : 0, now).catch(() => 0);
        out.members.push(`${ws}:${mid}`);
    }
    return out;
}
