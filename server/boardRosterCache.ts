const BUMP = "UPDATE board_cache_ver SET v = v + 1 WHERE k = 'roster';";
const CFG_FACE = (r: "NEW" | "OLD") => `(${r}.k LIKE 'avatar:%' OR ${r}.k = 'main_project_avatar')`;
export const WS_CACHE_VER_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS board_cache_ver (k TEXT PRIMARY KEY, v INTEGER NOT NULL)",
    "INSERT OR IGNORE INTO board_cache_ver (k, v) VALUES ('roster', abs(random() % 1000000000))",
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_mem_ins AFTER INSERT ON board_members BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_mem_del AFTER DELETE ON board_members BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_mem_upd AFTER UPDATE OF name, kind, status, avatar, cover ON board_members BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_gm_ins AFTER INSERT ON board_group_members BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_gm_del AFTER DELETE ON board_group_members BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_gm_upd AFTER UPDATE ON board_group_members BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_grp_ins AFTER INSERT ON board_groups BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_grp_del AFTER DELETE ON board_groups BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_grp_upd AFTER UPDATE ON board_groups BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_prj_ins AFTER INSERT ON board_projects BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_prj_del AFTER DELETE ON board_projects BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_prj_upd AFTER UPDATE OF avatar ON board_projects BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_cfg_ins AFTER INSERT ON board_config WHEN ${CFG_FACE("NEW")} BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_cfg_del AFTER DELETE ON board_config WHEN ${CFG_FACE("OLD")} BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_bcv_cfg_upd AFTER UPDATE ON board_config WHEN ${CFG_FACE("OLD")} OR ${CFG_FACE("NEW")} BEGIN ${BUMP} END`,
    "CREATE INDEX IF NOT EXISTS idx_board_sessions_member ON board_sessions(member_id, revoked_at)",
].join(";\n") + ";";
type Bucket = {
    groups: Map<number, {
        at: number;
        ver: number | null;
        v: {
            groups: number[];
            mutedGroups: number[];
            archivedGroups?: number[];
            adminOnlyGroups?: number[];
        };
    }>;
    slots: Map<string, {
        ver: number;
        v: unknown;
    }>;
    cfg?: Map<string, {
        ver: number;
        at: number;
        row: {
            v: unknown;
        } | null;
    }>;
    cfgNoVerUntil?: number;
};
const keyOf = new WeakMap<object, string>();
const byObj = new WeakMap<object, Bucket>();
const byKey = new Map<string, Bucket>();
const MAX_KEYS = 500, MAX_MEMBERS = 5000;
export const BOARD_CH_FACE_NAME_SQL = "SELECT k, v FROM board_config WHERE (k >= 'avatar:' AND k < 'avatar;') OR (k >= 'name:' AND k < 'name;')";
export function bindCacheKey(db: object | null | undefined, key: string): void { if (db)
    keyOf.set(db, key); }
export function bucketOf(db: object, create = true): Bucket | undefined {
    const k = keyOf.get(db);
    let b = k ? byKey.get(k) : byObj.get(db);
    if (!b && create) {
        b = { groups: new Map(), slots: new Map() };
        if (k) {
            if (byKey.size >= MAX_KEYS)
                byKey.clear();
            byKey.set(k, b);
        }
        else
            byObj.set(db, b);
    }
    if (b && b.groups.size > MAX_MEMBERS)
        b.groups.clear();
    return b;
}
export async function rosterVersion(db: D1Database): Promise<number | null> {
    const pre = (await import("./boardCfgCache")).takePrefetched(db);
    return pre ?? rosterVersionRead(db);
}
export async function rosterVersionRead(db: D1Database): Promise<number | null> {
    try {
        const r: any = await db.prepare("SELECT v FROM board_cache_ver WHERE k = 'roster'").first();
        const n = Number(r?.v);
        return r && Number.isFinite(n) ? n : null;
    }
    catch {
        return null;
    }
}
export async function withRoster<T>(db: D1Database, slot: string, build: () => Promise<T>): Promise<T> {
    const ver = await rosterVersion(db);
    if (ver == null)
        return await build();
    const b = bucketOf(db)!;
    const hit = b.slots.get(slot);
    if (hit && hit.ver === ver)
        return structuredClone(hit.v as T);
    const v = await build();
    b.slots.set(slot, { ver, v: structuredClone(v) });
    return v;
}
export const FACE_SQL_OLD = "SELECT 1 x FROM board_members WHERE instr(avatar, ?) > 0 OR instr(cover, ?) > 0 UNION ALL SELECT 1 FROM board_groups WHERE instr(avatar, ?) > 0 UNION ALL SELECT 1 FROM board_projects WHERE instr(avatar, ?) > 0 UNION ALL SELECT 1 FROM board_config WHERE (k LIKE 'avatar:%' OR k = 'main_project_avatar') AND instr(v, ?) > 0 LIMIT 1";
export async function isFaceFile(db: D1Database, q: string): Promise<boolean> {
    try {
        const ver = await rosterVersion(db);
        if (ver == null)
            return !!(await db.prepare(FACE_SQL_OLD).bind(q, q, q, q, q).first());
        const strs = await withRoster(db, "faces", async () => {
            const rs = await db.batch([
                db.prepare("SELECT avatar a, cover b FROM board_members WHERE avatar IS NOT NULL OR cover IS NOT NULL"),
                db.prepare("SELECT avatar a FROM board_groups WHERE avatar IS NOT NULL"),
                db.prepare("SELECT avatar a FROM board_projects WHERE avatar IS NOT NULL"),
                db.prepare("SELECT v a FROM board_config WHERE (k LIKE 'avatar:%' OR k = 'main_project_avatar') AND v IS NOT NULL"),
            ]);
            const out: string[] = [];
            for (const r of rs)
                for (const row of ((r as any).results || []) as any[])
                    for (const x of [row.a, row.b])
                        if (x != null)
                            out.push(String(x));
            return out;
        });
        return strs.some((s) => s.includes(q));
    }
    catch {
        return false;
    }
}
