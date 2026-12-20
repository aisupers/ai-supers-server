import { wakeKind, type WakeMember, type WakeMsg } from "./boardWakeStats";
import { connectorSchema } from "./connectorPair";
export const ACK_RETRY_MS = 30000;
export const ACK_MAX_TRIES = 3;
export const STALE_BACKLOG_MS = 30 * 60000;
export const PROGRAMS = ["claude-code", "codex", "openclaw"] as const;
const AI_KINDS = new Set(["dev", "lead", "tester"]);
export type AiFrame = {
    t: "ai";
    ai: number;
    ch: string;
    id: number;
    kind: "dm" | "at" | "all";
    dev: number;
    skipped?: number;
    conv?: number;
    temp?: true;
};
async function convBits(db: D1Database, ch: string): Promise<{
    conv?: number;
    temp?: true;
}> {
    const C = await import("./boardConv108935");
    const s = C.splitConvCh(ch);
    return s.conv ? C.convFrameBits(db, s.conv) : {};
}
const SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_ai_device (ai_member_id INTEGER PRIMARY KEY, device_id INTEGER NOT NULL, program TEXT NOT NULL, folder TEXT NOT NULL, by_id INTEGER, created_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wsaidev_dev ON ws_ai_device(device_id)",
    "CREATE TABLE IF NOT EXISTS ws_ai_pending (ai_member_id INTEGER NOT NULL, msg_id INTEGER NOT NULL, channel TEXT NOT NULL, kind TEXT NOT NULL, device_id INTEGER NOT NULL, pushed_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 1, acked_at INTEGER, PRIMARY KEY (ai_member_id, msg_id))",
    "CREATE INDEX IF NOT EXISTS ix_wsaipend_retry ON ws_ai_pending(acked_at, pushed_at)",
    "CREATE INDEX IF NOT EXISTS ix_wsaipend_dev ON ws_ai_pending(device_id, acked_at)",
    "CREATE TABLE IF NOT EXISTS ws_ai_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, ai_member_id INTEGER NOT NULL, device_id INTEGER NOT NULL, msg_id INTEGER, ok INTEGER NOT NULL, ms INTEGER, ctx_pct INTEGER, err TEXT, created_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wsairuns_ai ON ws_ai_runs(ai_member_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_wsairuns_dev ON ws_ai_runs(device_id, created_at)",
    "CREATE TABLE IF NOT EXISTS ws_ai_health (ai_member_id INTEGER PRIMARY KEY, device_id INTEGER NOT NULL, health TEXT NOT NULL, at INTEGER NOT NULL)",
];
const ALTERS = ["ALTER TABLE ws_ai_pending ADD COLUMN skipped INTEGER", "ALTER TABLE ws_ai_pending ADD COLUMN note TEXT"];
const done = new WeakSet<object>();
export async function connectorAiSchema(db: D1Database): Promise<void> {
    if (done.has(db))
        return;
    await connectorSchema(db);
    for (const s of SCHEMA)
        await db.prepare(s).run();
    for (const s of ALTERS)
        await db.prepare(s).run().catch(() => { });
    done.add(db);
}
export async function aiMount(db: D1Database, deviceId: number, aiId: number, programIn: unknown, byId: number, now = Date.now()): Promise<{
    ok: true;
} | {
    error: string;
}> {
    await connectorAiSchema(db);
    const program = String(programIn || "claude-code");
    if (!(PROGRAMS as readonly string[]).includes(program))
        return { error: "bad_program" };
    const dev: any = await db.prepare("SELECT id FROM ws_devices WHERE id = ? AND status = 'active'").bind(deviceId).first();
    if (!dev)
        return { error: "no_device" };
    const m: any = await db.prepare("SELECT id, kind FROM board_members WHERE id = ?").bind(aiId).first().catch(() => null);
    if (!m || !AI_KINDS.has(String(m.kind)))
        return { error: "not_ai" };
    await db.prepare("INSERT INTO ws_ai_device (ai_member_id, device_id, program, folder, by_id, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(ai_member_id) DO UPDATE SET device_id = excluded.device_id, program = excluded.program, by_id = excluded.by_id, created_at = excluded.created_at")
        .bind(aiId, deviceId, program, String(aiId), byId, now).run();
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_ai_cursor (k TEXT PRIMARY KEY, v INTEGER NOT NULL)").run();
    await db.prepare("INSERT OR IGNORE INTO ws_ai_cursor (k, v) SELECT 'msg', coalesce(max(id), 0) FROM board_messages").run().catch(() => { });
    return { ok: true };
}
export async function aiUnmount(db: D1Database, deviceId: number, aiId: number): Promise<boolean> {
    await connectorAiSchema(db);
    const r = await db.prepare("DELETE FROM ws_ai_device WHERE ai_member_id = ? AND device_id = ?").bind(aiId, deviceId).run();
    return Number(r.meta?.changes || 0) > 0;
}
export async function deviceAis(db: D1Database, deviceId: number): Promise<{
    ai_id: number;
    name: string;
    program: string;
    folder: string;
}[]> {
    await connectorAiSchema(db);
    const rows = (((await db.prepare("SELECT d.ai_member_id, d.program, d.folder, m.name FROM ws_ai_device d LEFT JOIN board_members m ON m.id = d.ai_member_id WHERE d.device_id = ? ORDER BY d.ai_member_id").bind(deviceId).all()).results || []) as any[]);
    return rows.map((r) => ({ ai_id: Number(r.ai_member_id), name: String(r.name || ""), program: String(r.program), folder: String(r.folder) }));
}
export async function aiDispatch(db: D1Database, msg: WakeMsg, groupMembers: Map<number, Set<number>>, now = Date.now()): Promise<{
    device: number;
    frame: AiFrame;
}[]> {
    await connectorAiSchema(db);
    const mounted = (((await db.prepare("SELECT d.ai_member_id, d.device_id, m.name, m.kind, m.project_id, v.ver FROM ws_ai_device d JOIN board_members m ON m.id = d.ai_member_id JOIN ws_devices v ON v.id = d.device_id AND v.status = 'active'").all()).results || []) as any[]);
    const out: {
        device: number;
        frame: AiFrame;
    }[] = [];
    for (const r of mounted) {
        const mem: WakeMember = { id: Number(r.ai_member_id), name: String(r.name || ""), kind: String(r.kind || ""), projectId: r.project_id == null ? null : Number(r.project_id) };
        const k = wakeKind(msg, mem, groupMembers);
        if (!k)
            continue;
        const CV = await import("./boardConv108935");
        const chName = CV.convChName(msg.channel, (msg as any).conv);
        const bits = await convBits(db, chName);
        if (bits.temp && !CV.verGte(r.ver, CV.CONV_MIN_CONNECTOR)) {
            console.warn(`[conv] 临时对话 ${bits.conv} 没派给 AI ${mem.id}：电脑 ${r.device_id} 的连接器 ${String(r.ver || "?")} < ${CV.CONV_MIN_CONNECTOR}`);
            continue;
        }
        const ins = await db.prepare("INSERT OR IGNORE INTO ws_ai_pending (ai_member_id, msg_id, channel, kind, device_id, pushed_at, tries) VALUES (?, ?, ?, ?, ?, ?, 1)").bind(mem.id, msg.id, chName, k, Number(r.device_id), now).run();
        if (!Number(ins.meta?.changes || 0))
            continue;
        out.push({ device: Number(r.device_id), frame: { t: "ai", ai: mem.id, ch: chName, id: msg.id, kind: k, dev: Number(r.device_id), ...bits } });
    }
    return out;
}
export async function aiAck(db: D1Database, deviceId: number, aiId: number, msgId: number, now = Date.now()): Promise<{
    ok: true;
    dup?: true;
} | {
    error: string;
}> {
    await connectorAiSchema(db);
    const mine: any = await db.prepare("SELECT 1 FROM ws_ai_device WHERE ai_member_id = ? AND device_id = ?").bind(aiId, deviceId).first();
    if (!mine)
        return { error: "not_your_ai" };
    const r = await db.prepare("UPDATE ws_ai_pending SET acked_at = ? WHERE ai_member_id = ? AND msg_id = ? AND acked_at IS NULL").bind(now, aiId, msgId).run();
    return Number(r.meta?.changes || 0) > 0 ? { ok: true } : { ok: true, dup: true };
}
export async function aiRun(db: D1Database, deviceId: number, b: {
    ai?: unknown;
    id?: unknown;
    ok?: unknown;
    ms?: unknown;
    ctx_pct?: unknown;
    err?: unknown;
}, now = Date.now()): Promise<{
    ok: true;
} | {
    error: string;
}> {
    await connectorAiSchema(db);
    const ai = Math.floor(Number(b?.ai)), id = Math.floor(Number(b?.id)) || null;
    if (!(ai > 0))
        return { error: "bad_ai" };
    const mine: any = await db.prepare("SELECT 1 FROM ws_ai_device WHERE ai_member_id = ? AND device_id = ?").bind(ai, deviceId).first();
    if (!mine)
        return { error: "not_your_ai" };
    const err = b?.err == null ? null : String(b.err).replace(/[^a-z_]/g, "").slice(0, 20) || "failed";
    const ms = Math.max(0, Math.min(86400000, Math.floor(Number(b?.ms) || 0))), ctx = Math.max(0, Math.min(100, Math.floor(Number(b?.ctx_pct) || 0)));
    await db.prepare("INSERT INTO ws_ai_runs (ai_member_id, device_id, msg_id, ok, ms, ctx_pct, err, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(ai, deviceId, id, b?.ok === true ? 1 : 0, ms, ctx, err, now).run();
    if (Math.random() < 0.02)
        await db.prepare("DELETE FROM ws_ai_runs WHERE created_at < ?").bind(now - 90 * 86400000).run();
    return { ok: true };
}
export const DEVICE_SEEN_EVERY_MS = 4 * 60000;
export async function aiStatus(db: D1Database, deviceId: number, b: {
    ver?: unknown;
    os?: unknown;
    arch?: unknown;
    ais?: unknown;
    linked?: unknown;
}, now = Date.now()): Promise<{
    ok: true;
    pending: {
        ai: number;
        id: number;
        ch: string;
        kind: string;
        skipped?: number;
        conv?: number;
        temp?: true;
    }[];
}> {
    await connectorAiSchema(db);
    const clean = (v: unknown, n: number) => String(v ?? "").replace(/[^\w.\-]/g, "").slice(0, n) || null;
    await db.prepare("UPDATE ws_devices SET ver = COALESCE(?, ver), os = COALESCE(?, os), arch = COALESCE(?, arch), last_seen = ? WHERE id = ? AND (last_seen IS NULL OR last_seen < ? OR COALESCE(ver, '') != COALESCE(?, ver, ''))")
        .bind(clean(b?.ver, 20), clean(b?.os, 10), clean(b?.arch, 10), now, deviceId, now - DEVICE_SEEN_EVERY_MS, clean(b?.ver, 20)).run();
    if (b && (b as any).linked !== undefined) {
        const { cleanLinked } = await import("./connectorPair");
        const n = cleanLinked((b as any).linked);
        await db.prepare("UPDATE ws_devices SET linked = ? WHERE id = ? AND COALESCE(linked, -1) != ?").bind(n, deviceId, n).run().catch(() => { });
    }
    await (await import("./boardConnectorOnline")).connectorHealthSave(db, deviceId, b?.ais, now).catch(() => 0);
    await aiCollapseStale(db, deviceId, now);
    const rows = (((await db.prepare("SELECT p.ai_member_id, p.msg_id, p.channel, p.kind, p.skipped FROM ws_ai_pending p JOIN ws_ai_device d ON d.ai_member_id = p.ai_member_id AND d.device_id = p.device_id WHERE p.device_id = ? AND p.acked_at IS NULL ORDER BY p.msg_id LIMIT 200").bind(deviceId).all()).results || []) as any[]);
    const pending = [];
    for (const r of rows)
        pending.push({ ai: Number(r.ai_member_id), id: Number(r.msg_id), ch: String(r.channel), kind: String(r.kind), ...(Number(r.skipped) > 0 ? { skipped: Number(r.skipped) } : {}), ...(await convBits(db, String(r.channel))) });
    return { ok: true, pending };
}
export async function aiCollapseStale(db: D1Database, deviceId: number, now = Date.now()): Promise<number> {
    const cut = now - STALE_BACKLOG_MS;
    const grp = (((await db.prepare("SELECT ai_member_id, max(msg_id) keep, count(*) n FROM ws_ai_pending WHERE device_id = ? AND acked_at IS NULL AND pushed_at < ? GROUP BY ai_member_id HAVING count(*) > 1").bind(deviceId, cut).all()).results || []) as any[]);
    let total = 0;
    for (const g of grp) {
        const ai = Number(g.ai_member_id), keep = Number(g.keep);
        const carried: any = await db.prepare("SELECT coalesce(sum(skipped), 0) s FROM ws_ai_pending WHERE device_id = ? AND ai_member_id = ? AND acked_at IS NULL AND pushed_at < ? AND msg_id < ?").bind(deviceId, ai, cut, keep).first();
        const u = await db.prepare("UPDATE ws_ai_pending SET acked_at = ?, note = 'stale_backlog' WHERE device_id = ? AND ai_member_id = ? AND acked_at IS NULL AND pushed_at < ? AND msg_id < ?").bind(now, deviceId, ai, cut, keep).run();
        const c = Number(u.meta?.changes || 0);
        if (!c)
            continue;
        await db.prepare("UPDATE ws_ai_pending SET skipped = coalesce(skipped, 0) + ? WHERE ai_member_id = ? AND msg_id = ?").bind(c + Number(carried?.s || 0), ai, keep).run();
        total += c;
    }
    return total;
}
export async function aiRepushDue(db: D1Database, now = Date.now()): Promise<{
    device: number;
    frame: AiFrame;
}[]> {
    await connectorAiSchema(db);
    const rows = (((await db.prepare("SELECT ai_member_id, msg_id, channel, kind, device_id, skipped FROM ws_ai_pending WHERE acked_at IS NULL AND pushed_at < ? AND tries < ? LIMIT 100").bind(now - ACK_RETRY_MS, ACK_MAX_TRIES).all()).results || []) as any[]);
    const out: {
        device: number;
        frame: AiFrame;
    }[] = [];
    for (const r of rows) {
        const u = await db.prepare("UPDATE ws_ai_pending SET tries = tries + 1, pushed_at = ? WHERE ai_member_id = ? AND msg_id = ? AND acked_at IS NULL AND pushed_at < ?").bind(now, r.ai_member_id, r.msg_id, now - ACK_RETRY_MS).run();
        if (Number(u.meta?.changes || 0))
            out.push({ device: Number(r.device_id), frame: { t: "ai", ai: Number(r.ai_member_id), ch: String(r.channel), id: Number(r.msg_id), kind: r.kind, dev: Number(r.device_id), ...(Number(r.skipped) > 0 ? { skipped: Number(r.skipped) } : {}), ...(await convBits(db, String(r.channel))) } });
    }
    return out;
}
export async function aiDispatchNew(db: D1Database, now = Date.now(), inWs = false): Promise<{
    device: number;
    frame: AiFrame;
}[]> {
    try {
        if (!(await db.prepare("SELECT 1 FROM ws_ai_device LIMIT 1").first()))
            return [];
    }
    catch {
        return [];
    }
    await connectorAiSchema(db);
    await db.prepare("CREATE TABLE IF NOT EXISTS ws_ai_cursor (k TEXT PRIMARY KEY, v INTEGER NOT NULL)").run();
    const cur: any = await db.prepare("SELECT v FROM ws_ai_cursor WHERE k = 'msg'").first();
    if (!cur) {
        const mx: any = await db.prepare("SELECT max(id) m FROM board_messages").first();
        await db.prepare("INSERT OR IGNORE INTO ws_ai_cursor (k, v) VALUES ('msg', ?)").bind(Number(mx?.m || 0)).run();
        return aiRepushDue(db, now);
    }
    const cvCol = await (await import("./boardConv108935")).convColOk(db);
    const msgs = (((await db.prepare(`SELECT id, channel, author, role, content${cvCol ? ", conv_id" : ""} FROM board_messages WHERE id > ? ORDER BY id LIMIT 50`).bind(Number(cur.v)).all()).results || []) as any[]);
    if (!msgs.length)
        return aiRepushDue(db, now);
    const top = Number(msgs[msgs.length - 1].id);
    const mv = await db.prepare("UPDATE ws_ai_cursor SET v = ? WHERE k = 'msg' AND v = ?").bind(top, Number(cur.v)).run();
    if (!Number(mv.meta?.changes || 0))
        return aiRepushDue(db, now);
    const gids = [...new Set(msgs.map((m) => /^c:(\d+)$/.exec(String(m.channel))?.[1]).filter(Boolean).map(Number))];
    const gm = new Map<number, Set<number>>();
    if (gids.length)
        for (const r of (((await db.prepare("SELECT group_id, member_id FROM board_group_members WHERE group_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(gids)).all()).results || []) as any[])) {
            const s = gm.get(Number(r.group_id)) || new Set<number>();
            s.add(Number(r.member_id));
            gm.set(Number(r.group_id), s);
        }
    const out: {
        device: number;
        frame: AiFrame;
    }[] = [];
    for (const m of msgs)
        out.push(...await aiDispatch(db, { id: Number(m.id), channel: String(m.channel), author: String(m.author || ""), role: String(m.role || ""), content: String(m.content || ""), ws: inWs, ...(Number(m.conv_id) > 0 ? { conv: Number(m.conv_id) } : {}) } as WakeMsg, gm, now));
    out.push(...await aiRepushDue(db, now));
    return out;
}
