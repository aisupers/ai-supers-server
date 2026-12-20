export const CONV_SCHEMA = `ALTER TABLE board_messages ADD COLUMN conv_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_board_messages_conv ON board_messages(channel, conv_id, id) WHERE conv_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS board_convs (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, ai_id INTEGER NOT NULL, title TEXT NOT NULL, temp INTEGER NOT NULL DEFAULT 0, archived_at INTEGER, created_by INTEGER NOT NULL, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_board_convs_ch ON board_convs(channel, archived_at, last_at);`;
export const CONV_MIN_CONNECTOR = "0.1.15";
export const CONV_MAX_OPEN = 50;
export const CONV_TITLE_MAX = 40;
export const AI_KINDS = new Set(["dev", "lead", "tester"]);
const PAIR_RE = /^x:(\d{1,9}):(\d{1,9})$/;
const BOSS_RE = /^b:(\d{1,9})$/;
export const DM_RE = /^(?:x:\d{1,9}:\d{1,9}|b:\d{1,9})$/;
const CONV_CH_RE = /^(x:\d{1,9}:\d{1,9}|b:\d{1,9})~(\d{1,9})$/;
export function splitConvCh(raw: unknown): {
    ch: string;
    conv: number;
} {
    const s = String(raw ?? "");
    const m = CONV_CH_RE.exec(s);
    return m ? { ch: m[1], conv: Number(m[2]) } : { ch: s, conv: 0 };
}
export const convChName = (ch: string, conv: unknown) => (Number(conv) > 0 && DM_RE.test(ch) ? `${ch}~${Number(conv)}` : ch);
export const cleanTitle = (t: unknown) => String(t ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, CONV_TITLE_MAX);
export async function pairParties(db: D1Database, ch: string): Promise<{
    ai: number;
    human: number;
} | null> {
    const bm = BOSS_RE.exec(ch);
    if (bm) {
        const n = Number(bm[1]);
        const rows = ((await db.prepare("SELECT id, kind FROM board_members WHERE id = ? OR kind = 'boss' ORDER BY id").bind(n).all()).results || []) as any[];
        const ai = rows.find((r) => Number(r.id) === n), boss = rows.find((r) => String(r.kind) === "boss");
        return ai && AI_KINDS.has(String(ai.kind)) && boss && Number(boss.id) !== n ? { ai: n, human: Number(boss.id) } : null;
    }
    const m = PAIR_RE.exec(ch);
    if (!m)
        return null;
    const a = Number(m[1]), b = Number(m[2]);
    const rows = ((await db.prepare("SELECT id, kind FROM board_members WHERE id IN (?, ?)").bind(a, b).all()).results || []) as any[];
    const isAi = (id: number) => AI_KINDS.has(String(rows.find((r) => Number(r.id) === id)?.kind || ""));
    if (isAi(a) === isAi(b))
        return null;
    return isAi(a) ? { ai: a, human: b } : { ai: b, human: a };
}
export async function convOf(db: D1Database, ch: string, conv: number): Promise<{
    id: number;
    ai_id: number;
    temp: number;
    archived_at: number | null;
    title: string;
} | null> {
    if (!(conv > 0))
        return null;
    const r: any = await db.prepare("SELECT id, ai_id, temp, archived_at, title FROM board_convs WHERE id = ? AND channel = ?").bind(conv, ch).first().catch(() => null);
    return r ? { id: Number(r.id), ai_id: Number(r.ai_id), temp: Number(r.temp) ? 1 : 0, archived_at: r.archived_at == null ? null : Number(r.archived_at), title: String(r.title) } : null;
}
export function verGte(v: unknown, min: string): boolean {
    const a = String(v || "").replace(/^v/i, "").split(/[.+-]/).map((x) => parseInt(x, 10) || 0);
    const b = min.split(".").map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const d = (a[i] || 0) - (b[i] || 0);
        if (d)
            return d > 0;
    }
    return true;
}
export async function convSupport(db: D1Database, ai: number): Promise<{
    ok: boolean;
    why?: "not_mounted" | "old_connector";
    ver?: string;
}> {
    const r: any = await db.prepare("SELECT v.ver FROM ws_ai_device d JOIN ws_devices v ON v.id = d.device_id AND v.status = 'active' WHERE d.ai_member_id = ?").bind(ai).first().catch(() => null);
    if (!r)
        return { ok: false, why: "not_mounted" };
    return verGte(r.ver, CONV_MIN_CONNECTOR) ? { ok: true, ver: String(r.ver || "") } : { ok: false, why: "old_connector", ver: String(r.ver || "") };
}
export type ConvRow = {
    id: number;
    title: string;
    temp: boolean;
    archived: boolean;
    lastAt: number;
    createdAt: number;
};
export async function listConvs(db: D1Database, ch: string, withArchived = false): Promise<ConvRow[]> {
    const r = await db.prepare(`SELECT id, title, temp, archived_at, last_at, created_at FROM board_convs WHERE channel = ?${withArchived ? "" : " AND archived_at IS NULL"} ORDER BY last_at DESC LIMIT 200`).bind(ch).all().catch(() => ({ results: [] }));
    return ((r.results || []) as any[]).map((x) => ({ id: Number(x.id), title: String(x.title), temp: !!Number(x.temp), archived: x.archived_at != null, lastAt: Number(x.last_at), createdAt: Number(x.created_at) }));
}
export type ConvErr = "not_ai_dm" | "not_party" | "not_found" | "too_many" | "not_mounted" | "old_connector" | "bad_title";
export async function createConv(db: D1Database, who: {
    memberId?: number | null;
}, ch: string, o: {
    title?: unknown;
    temp?: unknown;
}, now = Date.now()): Promise<{
    ok: true;
    conv: ConvRow;
} | {
    ok: false;
    error: ConvErr;
}> {
    const p = await pairParties(db, ch);
    if (!p)
        return { ok: false, error: "not_ai_dm" };
    if (Number(who?.memberId) !== p.human)
        return { ok: false, error: "not_party" };
    const sup = await convSupport(db, p.ai);
    if (!sup.ok)
        return { ok: false, error: sup.why! };
    const temp = o.temp === true || o.temp === 1 || o.temp === "1";
    const title = cleanTitle(o.title) || (temp ? "临时对话" : "新对话");
    const ins = await db.prepare(`INSERT INTO board_convs (channel, ai_id, title, temp, created_by, created_at, last_at)
    SELECT ?, ?, ?, ?, ?, ?, ? WHERE (SELECT count(*) FROM board_convs WHERE channel = ? AND archived_at IS NULL) < ?`)
        .bind(ch, p.ai, title, temp ? 1 : 0, p.human, now, now, ch, CONV_MAX_OPEN).run();
    if (Number(ins.meta?.changes || 0) !== 1)
        return { ok: false, error: "too_many" };
    const id = Number(ins.meta?.last_row_id);
    return { ok: true, conv: { id, title, temp, archived: false, lastAt: now, createdAt: now } };
}
export async function editConv(db: D1Database, who: {
    memberId?: number | null;
}, ch: string, id: number, o: {
    title?: unknown;
    archived?: unknown;
}, now = Date.now()): Promise<{
    ok: true;
    conv: ConvRow;
} | {
    ok: false;
    error: ConvErr;
}> {
    const p = await pairParties(db, ch);
    if (!p)
        return { ok: false, error: "not_ai_dm" };
    if (Number(who?.memberId) !== p.human)
        return { ok: false, error: "not_party" };
    const c = await convOf(db, ch, id);
    if (!c)
        return { ok: false, error: "not_found" };
    if (o.title !== undefined) {
        const t = cleanTitle(o.title);
        if (!t)
            return { ok: false, error: "bad_title" };
        await db.prepare("UPDATE board_convs SET title = ? WHERE id = ? AND channel = ?").bind(t, id, ch).run();
    }
    if (o.archived !== undefined) {
        if (o.archived)
            await db.prepare("UPDATE board_convs SET archived_at = ? WHERE id = ? AND channel = ? AND archived_at IS NULL").bind(now, id, ch).run();
        else {
            const r = await db.prepare("UPDATE board_convs SET archived_at = NULL WHERE id = ? AND channel = ? AND archived_at IS NOT NULL AND (SELECT count(*) FROM board_convs WHERE channel = ? AND archived_at IS NULL) < ?").bind(id, ch, ch, CONV_MAX_OPEN).run();
            if (!Number(r.meta?.changes || 0) && c.archived_at != null)
                return { ok: false, error: "too_many" };
        }
    }
    const all = await listConvs(db, ch, true);
    return { ok: true, conv: all.find((x) => x.id === id)! };
}
export async function resolvePostConv(db: D1Database, rawCh: unknown, bodyConv: unknown): Promise<{
    ch: string;
    conv: number;
    error?: "bad_conv";
}> {
    const s = splitConvCh(rawCh);
    const conv = s.conv || (Number.isSafeInteger(Number(bodyConv)) && Number(bodyConv) > 0 ? Number(bodyConv) : 0);
    if (!conv)
        return { ch: s.ch, conv: 0 };
    if (!DM_RE.test(s.ch) || !(await convOf(db, s.ch, conv)))
        return { ch: s.ch, conv: 0, error: "bad_conv" };
    return { ch: s.ch, conv };
}
export async function touchConv(db: D1Database, conv: number, now = Date.now()): Promise<void> {
    if (conv > 0)
        await db.prepare("UPDATE board_convs SET last_at = ? WHERE id = ?").bind(now, conv).run().catch(() => { });
}
const CONV_COL = new Set<string>();
const CONV_COL_DB = new WeakSet<object>();
export async function convColOk(db: D1Database, key?: string): Promise<boolean> {
    if (key ? CONV_COL.has(key) : CONV_COL_DB.has(db as any))
        return true;
    try {
        await db.prepare("SELECT conv_id FROM board_messages LIMIT 0").all();
        if (key)
            CONV_COL.add(key);
        else
            CONV_COL_DB.add(db as any);
        return true;
    }
    catch {
        return false;
    }
}
export function convFilter(ch: string, conv: number): {
    sql: string;
    binds: unknown[];
} {
    if (conv > 0)
        return { sql: " AND conv_id = ?", binds: [conv] };
    if (DM_RE.test(ch))
        return { sql: " AND conv_id IS NULL", binds: [] };
    return { sql: "", binds: [] };
}
export async function convFrameBits(db: D1Database, conv: unknown): Promise<{
    conv?: number;
    temp?: true;
}> {
    const n = Number(conv);
    if (!(n > 0))
        return {};
    const r: any = await db.prepare("SELECT temp FROM board_convs WHERE id = ?").bind(n).first().catch(() => null);
    if (!r)
        return {};
    return Number(r.temp) ? { conv: n, temp: true } : { conv: n };
}
