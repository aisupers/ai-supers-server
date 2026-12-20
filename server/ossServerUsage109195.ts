export type OssCounts = {
    humans: number;
    ai: number;
    groups: number;
};
const COUNT_SQL = {
    humans: "SELECT COUNT(*) n FROM board_members WHERE status = 'active' AND kind IN ('boss', 'client')",
    ai: "SELECT COUNT(*) n FROM board_members WHERE status = 'active' AND kind = 'dev'",
    groups: "SELECT COUNT(*) n FROM board_groups WHERE status = 'active' AND id NOT IN (SELECT CAST(v AS INTEGER) FROM board_config WHERE k IN ('tg_k_free', 'tg_k_paid'))",
} as const;
const num = async (db: D1Database, sql: string) => Number(((await db.prepare(sql).first().catch(() => null)) as any)?.n || 0);
export async function ossServerCounts(home: D1Database, curWs: number, curDb: D1Database | null, open: (ws: number) => Promise<D1Database | null>): Promise<OssCounts> {
    const ids = (((await home.prepare("SELECT id FROM board_workspaces WHERE status = 'active'").all().catch(() => ({ results: [] }))).results || []) as any[]).map((r) => Number(r.id)).filter((n) => n > 0);
    if (curWs > 0 && !ids.includes(curWs))
        ids.push(curWs);
    const out: OssCounts = { humans: 0, ai: 0, groups: 0 };
    for (const ws of ids) {
        const db = ws === curWs && curDb ? curDb : await open(ws).catch(() => null);
        if (!db)
            continue;
        out.humans += await num(db, COUNT_SQL.humans);
        out.ai += await num(db, COUNT_SQL.ai);
        out.groups += await num(db, COUNT_SQL.groups);
    }
    return out;
}
export async function ossServerStoredBytes(home: D1Database, except?: number): Promise<number> {
    const rows = ((await home.prepare("SELECT k, v FROM board_config WHERE k LIKE 'ws_used:%'").all().catch(() => ({ results: [] }))).results || []) as any[];
    let sum = 0;
    for (const r of rows) {
        const ws = Number(String(r.k).slice(8));
        if (!(ws > 0) || ws === except)
            continue;
        const b = Number(r.v);
        if (Number.isFinite(b) && b > 0)
            sum += b;
    }
    return sum;
}
