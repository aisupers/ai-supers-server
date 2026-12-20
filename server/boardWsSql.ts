import { BOARD_WS_SCHEMA } from "./boardWorkspaceSchema";
import { UsageMeter, bjDay, KEEP_DAYS, type UsageCaps, type UsageDay, type UsageOp, type UsageVerdict } from "./boardWsUsage";
import { WS_AI_SCHEMA } from "./wsAiSchema";
import { WS_EMAIL_INVITE_SCHEMA } from "./wsEmailInviteSchema";
import { WS_PLUGIN_SCHEMA, WS_PLUGIN_F5_SCHEMA, WS_PLUGIN_2795_SCHEMA } from "./boardPlugins";
import { WS_CONN_SCHEMA, WS_CONFIRM_TICKET_SCHEMA, WS_CONN_NOTIFY_SCHEMA, WS_CONN_FEISHU_SCHEMA } from "./boardConnectorSchema";
import { WS_CACHE_VER_SCHEMA } from "./boardRosterCache";
import { WS_CFG_VER_SCHEMA, WS_CFG_VER2_SCHEMA } from "./boardCfgCache";
import { SUP_GREET_LINK_FIX } from "./supGreetFix";
import { WS_DOC_SCHEMA } from "./boardDocSchema";
import { CONV_SCHEMA } from "./boardConv108935";
import { WS_BUTLER_SCHEMA } from "./boardButlerSchema";
import { WS_DIARY_SCHEMA } from "./boardDiary";
import { WS_GF_VER_SCHEMA } from "./boardFileVersions";
import { WS_GEN_SCHEMA } from "./boardGenSettings";
import { WS_CALENDAR_SCHEMA } from "./boardCalendar";
import { WS_AI_KEYS_SCHEMA } from "./wsAiKeysSchema";
import { WS_COVER_SCHEMA } from "./boardCoverSchema";
import { WS_AI_PLAN_SCHEMA } from "./wsAiPlanSchema";
export const WS_MIGRATIONS: string[] = [
    BOARD_WS_SCHEMA,
    "ALTER TABLE board_messages ADD COLUMN edited_at INTEGER;\nALTER TABLE board_messages ADD COLUMN reactions TEXT;\nALTER TABLE board_messages ADD COLUMN touched_at INTEGER;\nALTER TABLE board_messages ADD COLUMN original_content TEXT;",
    "CREATE TABLE IF NOT EXISTS board_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, file_id TEXT NOT NULL, file_name TEXT, title TEXT NOT NULL, stage TEXT NOT NULL DEFAULT '1080', note TEXT, status TEXT NOT NULL DEFAULT 'pending', submitted_by INTEGER, submitted_name TEXT, created_at INTEGER NOT NULL, decided_by INTEGER, decided_name TEXT, decided_note TEXT, decided_at INTEGER);\nCREATE INDEX IF NOT EXISTS idx_board_reviews_status ON board_reviews(status, id);",
    "CREATE TABLE IF NOT EXISTS board_review_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, review_id INTEGER NOT NULL, t REAL NOT NULL DEFAULT 0, body TEXT NOT NULL, member_id INTEGER, author TEXT, created_at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, done_by TEXT, done_at INTEGER);\nCREATE INDEX IF NOT EXISTS idx_board_review_comments_rev ON board_review_comments(review_id, t);\nALTER TABLE board_reviews ADD COLUMN version INTEGER NOT NULL DEFAULT 1;\nALTER TABLE board_reviews ADD COLUMN parent_id INTEGER;",
    "CREATE TABLE IF NOT EXISTS board_translations (message_id INTEGER NOT NULL, lang TEXT NOT NULL, text TEXT NOT NULL, src_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, PRIMARY KEY (message_id, lang));",
    "ALTER TABLE board_favorites ADD COLUMN cat TEXT;",
    "CREATE TABLE IF NOT EXISTS board_prepubs (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, platform TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'video', account TEXT, title TEXT NOT NULL, body TEXT, tags TEXT, schedule_at TEXT, ai_label INTEGER NOT NULL DEFAULT 0, media TEXT, cover TEXT, note TEXT, status TEXT NOT NULL DEFAULT 'pending', submitted_by INTEGER, submitted_name TEXT, created_at INTEGER NOT NULL, check_name TEXT, check_note TEXT, check_at INTEGER, decided_by INTEGER, decided_name TEXT, decided_note TEXT, decided_at INTEGER, pub_url TEXT, pub_at INTEGER, version INTEGER NOT NULL DEFAULT 1, parent_id INTEGER);\nCREATE INDEX IF NOT EXISTS idx_board_prepubs_status ON board_prepubs(status, id);",
    "CREATE TABLE IF NOT EXISTS board_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, day TEXT NOT NULL, time TEXT, platforms TEXT, fmt TEXT, title TEXT NOT NULL, why TEXT, owner TEXT, status TEXT NOT NULL DEFAULT 'plan', note TEXT, created_by INTEGER, created_name TEXT, created_at INTEGER NOT NULL, updated_at INTEGER);\nCREATE INDEX IF NOT EXISTS idx_board_plans_day ON board_plans(day, id);",
    "ALTER TABLE board_plans ADD COLUMN code TEXT;",
    "CREATE TABLE IF NOT EXISTS board_reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, content TEXT NOT NULL, next_at INTEGER NOT NULL, every_min INTEGER NOT NULL DEFAULT 0, call INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_by INTEGER, created_name TEXT, created_at INTEGER NOT NULL, last_at INTEGER, fired INTEGER NOT NULL DEFAULT 0);\nCREATE INDEX IF NOT EXISTS idx_board_reminders_due ON board_reminders(active, next_at);",
    "ALTER TABLE board_reviews ADD COLUMN orient TEXT;\nALTER TABLE board_reviews ADD COLUMN lang TEXT;",
    "ALTER TABLE board_plans ADD COLUMN updated_by INTEGER;\nALTER TABLE board_plans ADD COLUMN updated_name TEXT;",
    "CREATE INDEX IF NOT EXISTS idx_board_messages_channel_id ON board_messages(channel, id);\nCREATE INDEX IF NOT EXISTS idx_board_group_members_member ON board_group_members(member_id);\nCREATE INDEX IF NOT EXISTS idx_board_wakes_member ON board_wakes(member_id, status);",
    "ALTER TABLE board_reviews ADD COLUMN cover_file_id TEXT;\nALTER TABLE board_reviews ADD COLUMN pub_title TEXT;\nALTER TABLE board_reviews ADD COLUMN pub_copy TEXT;",
    "CREATE TABLE IF NOT EXISTS board_message_files (key TEXT NOT NULL, message_id INTEGER NOT NULL, PRIMARY KEY (key, message_id)) WITHOUT ROWID;\nCREATE INDEX IF NOT EXISTS idx_board_message_files_msg ON board_message_files(message_id);\nCREATE TRIGGER IF NOT EXISTS trg_bmf_ins AFTER INSERT ON board_messages WHEN NEW.attachments IS NOT NULL AND json_valid(NEW.attachments) AND json_type(NEW.attachments) = 'array' BEGIN INSERT OR IGNORE INTO board_message_files (key, message_id) SELECT json_extract(value, '$.key'), NEW.id FROM json_each(NEW.attachments) WHERE json_extract(value, '$.key') IS NOT NULL; END;\nCREATE TRIGGER IF NOT EXISTS trg_bmf_upd AFTER UPDATE OF attachments ON board_messages BEGIN DELETE FROM board_message_files WHERE message_id = OLD.id; INSERT OR IGNORE INTO board_message_files (key, message_id) SELECT json_extract(value, '$.key'), NEW.id FROM json_each(CASE WHEN NEW.attachments IS NOT NULL AND json_valid(NEW.attachments) AND json_type(NEW.attachments) = 'array' THEN NEW.attachments ELSE '[]' END) WHERE json_extract(value, '$.key') IS NOT NULL; END;\nCREATE TRIGGER IF NOT EXISTS trg_bmf_del AFTER DELETE ON board_messages BEGIN DELETE FROM board_message_files WHERE message_id = OLD.id; END;\nINSERT OR IGNORE INTO board_message_files (key, message_id) SELECT json_extract(j.value, '$.key'), m.id FROM board_messages m, json_each(m.attachments) j WHERE m.attachments IS NOT NULL AND json_valid(m.attachments) AND json_type(m.attachments) = 'array' AND json_extract(j.value, '$.key') IS NOT NULL;",
    "CREATE INDEX IF NOT EXISTS idx_board_moments_member ON board_moments(member_id, id);",
    "ALTER TABLE board_favorites ADD COLUMN title TEXT;\nALTER TABLE board_favorites ADD COLUMN tags TEXT;\nCREATE TABLE IF NOT EXISTS board_fav_cats (member_id INTEGER NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (member_id, name)) WITHOUT ROWID;",
    "CREATE TABLE IF NOT EXISTS board_sso_pickups (h TEXT PRIMARY KEY, ticket TEXT NOT NULL, created_at INTEGER NOT NULL) WITHOUT ROWID;",
    "CREATE TABLE IF NOT EXISTS _ws_usage (day TEXT PRIMARY KEY, rows INTEGER NOT NULL DEFAULT 0, writes INTEGER NOT NULL DEFAULT 0, reqs INTEGER NOT NULL DEFAULT 0, light INTEGER NOT NULL DEFAULT 0, warned INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;",
    WS_AI_SCHEMA,
    "CREATE TABLE IF NOT EXISTS ws_invite_links (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER, revoked_at INTEGER);\nCREATE INDEX IF NOT EXISTS idx_ws_invite_links_member ON ws_invite_links(member_id, used_at, revoked_at);",
    WS_PLUGIN_SCHEMA,
    "ALTER TABLE board_members ADD COLUMN signature TEXT;",
    WS_CONN_SCHEMA,
    WS_CONFIRM_TICKET_SCHEMA,
    WS_CACHE_VER_SCHEMA,
    WS_PLUGIN_F5_SCHEMA,
    WS_CONN_NOTIFY_SCHEMA,
    SUP_GREET_LINK_FIX,
    WS_PLUGIN_2795_SCHEMA,
    WS_DOC_SCHEMA,
    WS_BUTLER_SCHEMA,
    WS_CONN_FEISHU_SCHEMA,
    WS_DIARY_SCHEMA,
    "ALTER TABLE board_reviews ADD COLUMN tools TEXT;",
    WS_GF_VER_SCHEMA,
    WS_GEN_SCHEMA,
    WS_CALENDAR_SCHEMA,
    WS_EMAIL_INVITE_SCHEMA,
    "ALTER TABLE ws_diary_entries ADD COLUMN rec_segs TEXT;\nALTER TABLE ws_diary_entries ADD COLUMN tx_reason TEXT;",
    WS_CFG_VER_SCHEMA,
    WS_AI_KEYS_SCHEMA,
    WS_COVER_SCHEMA,
    WS_AI_PLAN_SCHEMA,
    "ALTER TABLE board_messages ADD COLUMN ext_id INTEGER;\nCREATE INDEX IF NOT EXISTS idx_board_messages_ext ON board_messages(channel, ext_id) WHERE ext_id IS NOT NULL;",
    "CREATE TRIGGER IF NOT EXISTS trg_tg_owner_only BEFORE INSERT ON board_group_members WHEN EXISTS (SELECT 1 FROM board_config WHERE k IN ('tg_k_free', 'tg_k_paid') AND CAST(v AS INTEGER) = NEW.group_id) AND NEW.member_id IS NOT (SELECT created_by FROM board_groups WHERE id = NEW.group_id) BEGIN SELECT RAISE(IGNORE); END;",
    "ALTER TABLE board_sessions ADD COLUMN source TEXT;\nALTER TABLE board_devices ADD COLUMN source TEXT;",
    "ALTER TABLE ws_butler_ai ADD COLUMN switch_ok INTEGER;",
    "ALTER TABLE ws_butler_pairs ADD COLUMN hq_by TEXT;\nALTER TABLE ws_butlers ADD COLUMN hq_by TEXT;",
    "ALTER TABLE board_sessions ADD COLUMN via_unlock INTEGER;",
    "CREATE TABLE IF NOT EXISTS board_pq (member_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);",
    "CREATE TABLE IF NOT EXISTS board_blocks (member_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (member_id, blocked_id));\nCREATE INDEX IF NOT EXISTS idx_board_blocks_blocked ON board_blocks(blocked_id, member_id);",
    WS_CFG_VER2_SCHEMA,
    "ALTER TABLE board_groups ADD COLUMN post_policy TEXT;\nALTER TABLE board_groups ADD COLUMN archived_at INTEGER;\nALTER TABLE board_groups ADD COLUMN archived_by INTEGER;",
    "CREATE TRIGGER IF NOT EXISTS trg_sup_owner_only BEFORE INSERT ON board_group_members WHEN EXISTS (SELECT 1 FROM board_config WHERE k = 'sup_g_' || NEW.group_id) AND NEW.member_id IS NOT (SELECT created_by FROM board_groups WHERE id = NEW.group_id) BEGIN SELECT RAISE(IGNORE); END;\nDELETE FROM board_group_members WHERE EXISTS (SELECT 1 FROM board_config WHERE k = 'sup_g_' || board_group_members.group_id) AND member_id IS NOT (SELECT created_by FROM board_groups WHERE id = board_group_members.group_id);",
    CONV_SCHEMA,
];
export function splitSql(script: string): string[] {
    return script.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n")
        .split(/;\s*(?:\n|$)/).map((s) => s.trim()).filter(Boolean);
}
export type SqlLike = {
    exec(sql: string, ...params: unknown[]): {
        toArray(): any[];
        raw(): Iterable<unknown[]>;
        columnNames: string[];
        rowsRead?: number;
        rowsWritten?: number;
    };
};
export type Stmt = {
    sql: string;
    params: unknown[];
    nc?: 1;
};
export type QueryOut = {
    results: any[];
    meta: {
        changes: number;
        last_row_id: number;
        rows_read?: number;
    };
};
function norm(params: unknown[]): unknown[] {
    return (params || []).map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v));
}
export function castIntPlaceholders(sql: string, params: unknown[]): string {
    if (!params.some((v) => typeof v === "number" && Number.isSafeInteger(v)))
        return sql;
    let out = "", i = 0, q: string | null = null;
    for (const ch of sql) {
        if (q) {
            if (ch === q)
                q = null;
            out += ch;
            continue;
        }
        if (ch === "'" || ch === '"' || ch === "`") {
            q = ch;
            out += ch;
            continue;
        }
        if (ch === "?") {
            const v = params[i++];
            out += typeof v === "number" && Number.isSafeInteger(v) ? "CAST(? AS INTEGER)" : "?";
            continue;
        }
        out += ch;
    }
    return out;
}
function exec(sql: SqlLike, s: Stmt) { const p = norm(s.params); return sql.exec(castIntPlaceholders(s.sql, p), ...p); }
export class WsSqlCore {
    private meter: UsageMeter | null = null;
    constructor(private sql: SqlLike, private tx: <T>(fn: () => T) => T, private now: () => number = Date.now) { }
    private usage(): UsageMeter {
        if (!this.meter)
            this.meter = new UsageMeter((day) => (this.sql.exec("SELECT day, rows, writes, reqs, light, warned FROM _ws_usage WHERE day = ?", day).toArray()[0] as UsageDay) || null, (u) => {
                this.sql.exec("INSERT INTO _ws_usage (day, rows, writes, reqs, light, warned) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(day) DO UPDATE SET rows = excluded.rows, writes = excluded.writes, reqs = excluded.reqs, light = excluded.light, warned = excluded.warned", u.day, u.rows, u.writes, u.reqs, u.light, u.warned);
                this.sql.exec("DELETE FROM _ws_usage WHERE day < ?", bjDay(this.now() - KEEP_DAYS * 86400000));
            }, this.now());
        return this.meter;
    }
    static HEAVY_ROWS = 500;
    private heavySaid = new Map<string, number>();
    heavyLog: Array<{
        sql: string;
        rows: number;
    }> = [];
    private count(cur: {
        rowsRead?: number;
        rowsWritten?: number;
    }, returned: number, sql = "", nc = false): number {
        const read = typeof cur.rowsRead === "number" ? cur.rowsRead : returned;
        if (read >= WsSqlCore.HEAVY_ROWS && sql) {
            const k = sql.replace(/\s+/g, " ").slice(0, 300), t = this.now();
            if (t - (this.heavySaid.get(k) || 0) > 3600000) {
                this.heavySaid.set(k, t);
                if (this.heavySaid.size > 200)
                    this.heavySaid.clear();
                this.heavyLog.push({ sql: k, rows: read });
                if (this.heavyLog.length > 20)
                    this.heavyLog.shift();
                console.warn("[ws heavy query]", read, k);
            }
        }
        const written = typeof cur.rowsWritten === "number" ? cur.rowsWritten : 0;
        try {
            this.usage().addRows(nc ? 0 : read, written, this.now());
        }
        catch { }
        return read;
    }
    tick(op: UsageOp, caps: UsageCaps): UsageVerdict { return this.usage().tick(op, caps, this.now()); }
    credit(rows: number): void { try {
        this.usage().credit(rows, this.now());
    }
    catch { } }
    usageDays(n: number): UsageDay[] {
        this.usage().maybeFlush(this.now(), true);
        return this.sql.exec("SELECT day, rows, writes, reqs, light, warned FROM _ws_usage ORDER BY day DESC LIMIT ?", Math.max(1, Math.min(KEEP_DAYS, Math.floor(n) || 1))).toArray() as UsageDay[];
    }
    migrate(): number {
        this.sql.exec("CREATE TABLE IF NOT EXISTS _ws_meta (k TEXT PRIMARY KEY, v TEXT)");
        const row = this.sql.exec("SELECT v FROM _ws_meta WHERE k = 'version'").toArray()[0];
        let ver = Number(row?.v || 0);
        while (ver < WS_MIGRATIONS.length) {
            const script = WS_MIGRATIONS[ver];
            this.tx(() => {
                for (const st of splitSql(script))
                    this.sql.exec(st);
                this.sql.exec("INSERT OR REPLACE INTO _ws_meta (k, v) VALUES ('version', ?)", String(ver + 1));
            });
            ver++;
        }
        return ver;
    }
    private one(s: Stmt): QueryOut {
        const cur = exec(this.sql, s);
        const results = cur.toArray();
        const m = this.sql.exec("SELECT changes() AS c, last_insert_rowid() AS r").toArray()[0] || {};
        const read = this.count(cur, results.length, s.sql, s.nc === 1);
        return { results, meta: { changes: Number(m.c || 0), last_row_id: Number(m.r || 0), rows_read: read } };
    }
    query(s: Stmt): QueryOut { return this.one(s); }
    raw(s: Stmt, columnNames: boolean): unknown[][] {
        const cur = exec(this.sql, s);
        const rows = [...cur.raw()];
        this.count(cur, rows.length, s.sql, s.nc === 1);
        return columnNames ? [cur.columnNames, ...rows] : rows;
    }
    batch(list: Stmt[]): QueryOut[] { return this.tx(() => list.map((s) => this.one(s))); }
    execScript(script: string): number {
        const sts = splitSql(script);
        this.tx(() => { for (const st of sts)
            this.sql.exec(st); });
        return sts.length;
    }
}
export type WsDoStub = {
    query(s: Stmt): Promise<QueryOut>;
    raw(s: Stmt, columnNames: boolean): Promise<unknown[][]>;
    batch(list: Stmt[]): Promise<QueryOut[]>;
    execScript(script: string): Promise<number>;
    wipe(): Promise<void>;
    size(): Promise<number>;
    tick(op: UsageOp, caps: UsageCaps): Promise<UsageVerdict>;
    credit(rows: number): Promise<void>;
    usageDays(n: number): Promise<UsageDay[]>;
};
class DoStatement {
    constructor(private stub: WsDoStub, private sql: string, private params: unknown[] = [], private acc?: {
        rows: number;
        nc?: boolean;
    }) { }
    _parts(): Stmt { return this.acc?.nc ? { sql: this.sql, params: this.params, nc: 1 } : { sql: this.sql, params: this.params }; }
    bind(...values: unknown[]) { return new DoStatement(this.stub, this.sql, values, this.acc); }
    async all<T = Record<string, unknown>>(): Promise<{
        results: T[];
        success: true;
        meta: any;
    }> {
        const r = await this.stub.query(this._parts());
        if (this.acc)
            this.acc.rows += Number(r.meta?.rows_read) || 0;
        return { results: r.results as T[], success: true, meta: r.meta };
    }
    async first<T = unknown>(column?: string): Promise<T | null> {
        const { results } = await this.all<any>();
        const row = results[0];
        if (!row)
            return null;
        return (column ? row[column] : row) as T;
    }
    async run(): Promise<{
        success: true;
        meta: any;
        results: any[];
    }> {
        const r = await this.stub.query(this._parts());
        if (this.acc)
            this.acc.rows += Number(r.meta?.rows_read) || 0;
        return { success: true, meta: r.meta, results: r.results };
    }
    async raw<T = unknown[]>(options?: {
        columnNames?: boolean;
    }): Promise<T[]> {
        return (await this.stub.raw(this._parts(), !!options?.columnNames)) as T[];
    }
}
export function doD1(stub: WsDoStub, opts?: {
    noCount?: boolean;
}): D1Database {
    const acc = { rows: 0, nc: !!opts?.noCount };
    const api: any = {
        wsRowsAcc: acc,
        prepare: (sql: string) => new DoStatement(stub, sql, [], acc),
        batch: async (statements: any[]) => {
            const out = await stub.batch(statements.map((s: any) => s._parts()));
            for (const r of out)
                acc.rows += Number((r as any).meta?.rows_read) || 0;
            return out.map((r) => ({ results: r.results, success: true, meta: r.meta }));
        },
        exec: async (sql: string) => ({ count: await stub.execScript(sql), duration: 0 }),
        dump: async () => { throw new Error("工作台库不支持 dump"); },
        withSession: () => api,
        wsSize: () => stub.size(),
        wsTick: (op: UsageOp, caps: UsageCaps) => stub.tick(op, caps),
        wsCredit: (rows: number) => stub.credit(rows),
        wsUsageDays: (n: number) => stub.usageDays(n),
    };
    return api as D1Database;
}
