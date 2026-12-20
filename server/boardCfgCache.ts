import { AsyncLocalStorage } from "node:async_hooks";
import { bucketOf } from "./boardRosterCache";
export const CFG_CACHE_TTL_MS = 30000;
export const CFG_REQ_VER_MS = 1000;
export const CFG_NOVER_MS = 30000;
export const CFG_KEYS_V1 = [
    "no_internal", "no_main", "board_observers", "board_pairs", "client_admins", "cross_project_todo_viewers",
    "client_boss_dm", "student_group", "mgr_project_id", "mgr_no_mgrgroup", "call_testers",
    "board_watch_every", "board_wake_every",
] as const;
export const CFG_KEYS_V2 = ["no_groups", "project_observers"] as const;
export const CFG_CACHED_KEYS = [...CFG_KEYS_V1, ...CFG_KEYS_V2] as const;
const CACHED = new Set<string>(CFG_CACHED_KEYS);
export const CFG_VER_SQL = "SELECT v FROM board_cache_ver WHERE k = 'cfg'";
export const CFG_LOAD_SQL = `SELECT k, v FROM board_config WHERE k IN (${CFG_CACHED_KEYS.map(() => "?").join(", ")})`;
const IN_LIST = CFG_KEYS_V1.map((k) => `'${k}'`).join(", ");
const BUMP = "UPDATE board_cache_ver SET v = v + 1 WHERE k = 'cfg';";
export const WS_CFG_VER_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS board_cache_ver (k TEXT PRIMARY KEY, v INTEGER NOT NULL)",
    `CREATE TRIGGER IF NOT EXISTS trg_cfgv_ins AFTER INSERT ON board_config WHEN NEW.k IN (${IN_LIST}) BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_cfgv_del AFTER DELETE ON board_config WHEN OLD.k IN (${IN_LIST}) BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_cfgv_upd AFTER UPDATE ON board_config WHEN OLD.k IN (${IN_LIST}) OR NEW.k IN (${IN_LIST}) BEGIN ${BUMP} END`,
    "INSERT OR IGNORE INTO board_cache_ver (k, v) VALUES ('cfg', abs(random() % 1000000000))",
].join(";\n") + ";";
const IN_LIST2 = CFG_KEYS_V2.map((k) => `'${k}'`).join(", ");
export const WS_CFG_VER2_SCHEMA = [
    `CREATE TRIGGER IF NOT EXISTS trg_cfgv2_ins AFTER INSERT ON board_config WHEN NEW.k IN (${IN_LIST2}) BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_cfgv2_del AFTER DELETE ON board_config WHEN OLD.k IN (${IN_LIST2}) BEGIN ${BUMP} END`,
    `CREATE TRIGGER IF NOT EXISTS trg_cfgv2_upd AFTER UPDATE ON board_config WHEN OLD.k IN (${IN_LIST2}) OR NEW.k IN (${IN_LIST2}) BEGIN ${BUMP} END`,
].join(";\n") + ";";
type Memo = {
    at: number;
    p: Promise<number | null>;
};
type Scope = {
    vers: Map<object, Memo>;
};
const als = new AsyncLocalStorage<Scope>();
export function cfgScope<T>(fn: () => T): T { return als.run({ vers: new Map() }, fn); }
const preRoster = new WeakMap<object, Map<object, Memo>>();
export function takePrefetched(db: object): Promise<number | null> | null {
    const sc = als.getStore();
    if (!sc)
        return null;
    const b = bucketOf(db as any, false);
    if (!b)
        return null;
    const m = preRoster.get(sc), hit = m?.get(b);
    if (!hit)
        return null;
    m!.delete(b);
    return Date.now() - hit.at < CFG_REQ_VER_MS ? hit.p : null;
}
export function prewarmVersions(db: D1Database | null | undefined, rosterRead: () => Promise<number | null>): void {
    if (!db || !als.getStore())
        return;
    const sc = als.getStore()!;
    const b = bucketOf(db)!;
    reqVer(db, b as any, sc, Date.now()).catch(() => { });
    let m = preRoster.get(sc);
    if (!m) {
        m = new Map();
        preRoster.set(sc, m);
    }
    const p = rosterRead();
    p.catch(() => { });
    m.set(b, { at: Date.now(), p });
}
async function readVer(db: D1Database): Promise<number | null> {
    try {
        const r: any = await db.prepare(CFG_VER_SQL).first();
        const n = Number(r?.v);
        return r && Number.isFinite(n) ? n : null;
    }
    catch {
        return null;
    }
}
export const CFG_TRIG_CHECK_MS = 10 * 60000;
export const CFG_TRIG_SQL = "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND name IN ('trg_cfgv_ins', 'trg_cfgv_del', 'trg_cfgv_upd', 'trg_cfgv2_ins', 'trg_cfgv2_del', 'trg_cfgv2_upd')";
export function triggersCoverKeys(rows: Array<{
    name?: unknown;
    sql?: unknown;
}>): boolean {
    const byName = new Map(rows.map((r) => [String(r.name), String(r.sql || "")]));
    for (const op of ["ins", "del", "upd"]) {
        const v1 = byName.get(`trg_cfgv_${op}`);
        if (!v1)
            return false;
        const sql = v1 + "\n" + (byName.get(`trg_cfgv2_${op}`) || "");
        for (const k of CFG_CACHED_KEYS)
            if (!sql.includes(`'${k}'`))
                return false;
    }
    return true;
}
async function readTrigOk(db: D1Database): Promise<boolean> {
    try {
        return triggersCoverKeys(((await db.prepare(CFG_TRIG_SQL).all())?.results || []) as any[]);
    }
    catch {
        return false;
    }
}
type TrigMemo = {
    cfgTrigAt?: number;
    cfgTrigP?: Promise<boolean>;
};
function trigOk(db: D1Database, b: TrigMemo, now: number): Promise<boolean> {
    if (b.cfgTrigP && b.cfgTrigAt !== undefined && now - b.cfgTrigAt < CFG_TRIG_CHECK_MS)
        return b.cfgTrigP;
    b.cfgTrigAt = now;
    b.cfgTrigP = readTrigOk(db);
    return b.cfgTrigP;
}
function reqVer(db: D1Database, b: object & {
    cfgNoVerUntil?: number;
} & TrigMemo, sc: Scope, now: number): Promise<number | null> {
    const m = sc.vers.get(b);
    if (m && now - m.at < CFG_REQ_VER_MS)
        return m.p;
    if (b.cfgNoVerUntil && now < b.cfgNoVerUntil)
        return Promise.resolve(null);
    const p = trigOk(db, b, now).then((ok) => (ok ? readVer(db) : null)).then((v) => { if (v == null)
        b.cfgNoVerUntil = Date.now() + CFG_NOVER_MS; return v; });
    sc.vers.set(b, { at: now, p });
    return p;
}
export async function cfgRow(db: D1Database, k: string, orig?: () => Promise<any>): Promise<{
    v: any;
} | null> {
    const direct = (): Promise<{
        v: any;
    } | null> => (orig ? orig() : directRead(db, k));
    const sc = als.getStore();
    if (!sc || !CACHED.has(k) || !db)
        return direct();
    const b = bucketOf(db)!;
    const now = Date.now();
    const ver = await reqVer(db, b, sc, now);
    if (ver == null)
        return direct();
    const c = (b.cfg ??= new Map());
    const hit = c.get(k);
    if (hit && hit.ver === ver && now - hit.at < CFG_CACHE_TTL_MS)
        return hit.row ? { v: hit.row.v } : null;
    const rs: any = await db.prepare(CFG_LOAD_SQL).bind(...CFG_CACHED_KEYS).all();
    const got = new Map<string, any>();
    for (const r of (rs?.results || []) as any[])
        got.set(String(r.k), r.v);
    for (const key of CFG_CACHED_KEYS)
        c.set(key, { ver, at: now, row: got.has(key) ? { v: got.get(key) } : null });
    return got.has(k) ? { v: got.get(k) } : null;
}
function directRead(db: D1Database, k: string): Promise<{
    v: any;
} | null> {
    return (/^[a-z_]+$/.test(k) ? db.prepare(`SELECT v FROM board_config WHERE k = '${k}'`) : db.prepare("SELECT v FROM board_config WHERE k = ?").bind(k)).first() as any;
}
export function cfgTouched(db: D1Database | null | undefined): void {
    if (!db)
        return;
    const b = bucketOf(db, false);
    if (!b)
        return;
    b.cfg?.clear();
    b.cfgNoVerUntil = 0;
    als.getStore()?.vers.delete(b);
}
