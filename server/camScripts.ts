export const CAM_SCRIPT_STATUS = ["todo", "recorded", "published", "archived"] as const;
export const CAM_SCRIPT_SOURCES = ["secretary", "ip_coach", "boss", "translate"] as const;
export const CAM_SCRIPT_BODY_MAX = 20 * 1024;
export const CAM_SCRIPT_TITLE_MAX = 120;
export const CAM_SCRIPT_PROJECT_MAX = 40;
export const CAM_SCRIPT_INBOX = "收件箱";
export const CAM_SCRIPT_TRASH_MS = 30 * 24 * 3600000;
export const CAM_SCRIPT_INBOX_MEMBERS: Record<number, (typeof CAM_SCRIPT_SOURCES)[number]> = { 10: "secretary", 92: "ip_coach" };
export const CAM_SCRIPTS_SCHEMA = [
    `CREATE TABLE IF NOT EXISTS cam_scripts (id INTEGER PRIMARY KEY AUTOINCREMENT, ws INTEGER NOT NULL DEFAULT 0, project TEXT NOT NULL DEFAULT '收件箱', title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'todo', source TEXT NOT NULL DEFAULT 'boss', video_ids TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, rev INTEGER NOT NULL DEFAULT 1)`,
    "CREATE INDEX IF NOT EXISTS idx_cam_scripts_ws_upd ON cam_scripts(ws, updated_at)",
    "CREATE INDEX IF NOT EXISTS idx_cam_scripts_ws_proj ON cam_scripts(ws, project, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_cam_scripts_deleted ON cam_scripts(deleted_at)",
    "CREATE TABLE IF NOT EXISTS cam_script_revs (id INTEGER PRIMARY KEY AUTOINCREMENT, script_id INTEGER NOT NULL, ws INTEGER NOT NULL DEFAULT 0, rev INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', by_member INTEGER, at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS idx_cam_script_revs_script ON cam_script_revs(script_id, id)",
];
export const CAM_SCRIPT_REVS_KEEP = 20;
let ensured = false;
export async function ensureCamScripts(db: D1Database): Promise<void> {
    if (ensured)
        return;
    for (const s of CAM_SCRIPTS_SCHEMA)
        await db.prepare(s).run();
    ensured = true;
}
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const bytes = (s: string) => new TextEncoder().encode(s).length;
export function camScriptRow(r: any) {
    let vids: number[] = [];
    try {
        const v = JSON.parse(String(r.video_ids || "[]"));
        vids = Array.isArray(v) ? v.map(Number).filter((x) => x > 0) : [];
    }
    catch { }
    return {
        id: Number(r.id), project: String(r.project), title: String(r.title), body: r.deleted_at != null ? "" : String(r.body),
        status: String(r.status), source: String(r.source), videoIds: vids,
        createdAt: Number(r.created_at), updatedAt: Number(r.updated_at), deletedAt: r.deleted_at == null ? null : Number(r.deleted_at), rev: Number(r.rev),
    };
}
export function camScriptFields(b: any, partial: boolean): {
    ok: true;
    v: {
        title?: string;
        body?: string;
        status?: string;
        project?: string;
    };
} | {
    ok: false;
    error: string;
} {
    const v: any = {};
    if (b?.title !== undefined || !partial) {
        v.title = clean(b?.title, CAM_SCRIPT_TITLE_MAX);
        if (!v.title)
            return { ok: false, error: "标题不能空" };
    }
    if (b?.body !== undefined || !partial) {
        v.body = String(b?.body ?? "").replace(/\u0000/g, "");
        if (bytes(v.body) > CAM_SCRIPT_BODY_MAX)
            return { ok: false, error: "稿子太长了（单篇最多 20KB）" };
    }
    if (b?.status !== undefined) {
        if (!(CAM_SCRIPT_STATUS as readonly string[]).includes(String(b.status)))
            return { ok: false, error: "status 只能是 todo / recorded / published / archived" };
        v.status = String(b.status);
    }
    if (b?.project !== undefined)
        v.project = clean(b.project, CAM_SCRIPT_PROJECT_MAX) || CAM_SCRIPT_INBOX;
    return { ok: true, v };
}
export async function listCamScripts(db: D1Database, ws: number, since: number, limit = 200) {
    const lim = Math.min(Math.max(Number(limit) || 200, 1), 500);
    const rs = ((await db.prepare("SELECT * FROM cam_scripts WHERE ws = ? AND updated_at > ? ORDER BY updated_at ASC, id ASC LIMIT ?").bind(ws, Number(since) || 0, lim).all()).results || []) as any[];
    return { scripts: rs.map(camScriptRow), next: rs.length ? Number(rs[rs.length - 1].updated_at) : Number(since) || 0, more: rs.length === lim };
}
export async function upsertCamScript(db: D1Database, ws: number, b: any, now = Date.now(), source: (typeof CAM_SCRIPT_SOURCES)[number] = "boss", by: number | null = null): Promise<{
    ok: true;
    script: any;
    created: boolean;
} | {
    ok: false;
    status: number;
    error: string;
    conflict?: boolean;
    server?: any;
}> {
    const id = Number(b?.id) || 0;
    if (!id) {
        const f = camScriptFields(b, false);
        if (!f.ok)
            return { ok: false, status: 400, error: f.error };
        const src = (CAM_SCRIPT_SOURCES as readonly string[]).includes(source) ? source : "boss";
        const r: any = await db.prepare("INSERT INTO cam_scripts (ws, project, title, body, status, source, video_ids, created_at, updated_at, rev) VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, 1) RETURNING *")
            .bind(ws, f.v.project || CAM_SCRIPT_INBOX, f.v.title, f.v.body ?? "", f.v.status || "todo", src, now, now).first();
        return { ok: true, script: camScriptRow(r), created: true };
    }
    const cur: any = await db.prepare("SELECT * FROM cam_scripts WHERE id = ? AND ws = ?").bind(id, ws).first();
    if (!cur)
        return { ok: false, status: 404, error: "没有这篇稿子" };
    if (cur.deleted_at != null)
        return { ok: false, status: 410, error: "这篇已经在回收站了", conflict: true, server: camScriptRow(cur) };
    const base = Number(b?.baseRev);
    if (!(base > 0))
        return { ok: false, status: 400, error: "改稿要带 baseRev（你手上那版的 rev）" };
    if (base !== Number(cur.rev))
        return { ok: false, status: 409, error: "这篇在别处改过了，没覆盖", conflict: true, server: camScriptRow(cur) };
    const f = camScriptFields(b, true);
    if (!f.ok)
        return { ok: false, status: 400, error: f.error };
    const sets: string[] = [], args: any[] = [];
    for (const [k, v] of Object.entries(f.v)) {
        sets.push(`${k} = ?`);
        args.push(v);
    }
    const r: any = await db.prepare(`UPDATE cam_scripts SET ${sets.length ? sets.join(", ") + ", " : ""}updated_at = ?, rev = rev + 1 WHERE id = ? AND ws = ? AND rev = ? AND deleted_at IS NULL RETURNING *`)
        .bind(...args, now, id, ws, base).first();
    if (!r) {
        const again: any = await db.prepare("SELECT * FROM cam_scripts WHERE id = ? AND ws = ?").bind(id, ws).first();
        return { ok: false, status: 409, error: "这篇在别处改过了，没覆盖", conflict: true, server: again ? camScriptRow(again) : null };
    }
    if ((f.v.title !== undefined && f.v.title !== String(cur.title)) || (f.v.body !== undefined && f.v.body !== String(cur.body)))
        await saveCamScriptRev(db, ws, cur, by, now);
    return { ok: true, script: camScriptRow(r), created: false };
}
async function saveCamScriptRev(db: D1Database, ws: number, cur: any, by: number | null, now: number) {
    await db.prepare("INSERT INTO cam_script_revs (script_id, ws, rev, title, body, by_member, at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(Number(cur.id), ws, Number(cur.rev), String(cur.title), String(cur.body ?? ""), by, now).run();
    const cut: any = await db.prepare("SELECT id FROM cam_script_revs WHERE script_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?").bind(Number(cur.id), CAM_SCRIPT_REVS_KEEP - 1).first();
    if (cut)
        await db.prepare("DELETE FROM cam_script_revs WHERE script_id = ? AND id < ?").bind(Number(cur.id), Number(cut.id)).run();
}
export async function listCamScriptRevs(db: D1Database, ws: number, scriptId: number) {
    const rs = ((await db.prepare("SELECT id, rev, title, body, by_member, at FROM cam_script_revs WHERE script_id = ? AND ws = ? ORDER BY id DESC LIMIT ?").bind(Number(scriptId), ws, CAM_SCRIPT_REVS_KEEP).all()).results || []) as any[];
    return rs.map((r) => ({ revId: Number(r.id), rev: Number(r.rev), title: String(r.title), body: String(r.body), by: r.by_member == null ? null : Number(r.by_member), at: Number(r.at) }));
}
export async function getCamScriptRev(db: D1Database, ws: number, scriptId: number, revId: number) {
    const r: any = await db.prepare("SELECT id, rev, title, body FROM cam_script_revs WHERE id = ? AND script_id = ? AND ws = ?").bind(Number(revId), Number(scriptId), ws).first();
    return r ? { revId: Number(r.id), rev: Number(r.rev), title: String(r.title), body: String(r.body) } : null;
}
export async function softDeleteCamScript(db: D1Database, ws: number, id: number, now = Date.now()) {
    const r: any = await db.prepare("UPDATE cam_scripts SET deleted_at = ?, updated_at = ?, rev = rev + 1 WHERE id = ? AND ws = ? AND deleted_at IS NULL RETURNING *").bind(now, now, Number(id), ws).first();
    if (r)
        return { ok: true as const, script: camScriptRow(r) };
    const cur: any = await db.prepare("SELECT * FROM cam_scripts WHERE id = ? AND ws = ?").bind(Number(id), ws).first();
    return cur ? { ok: true as const, script: camScriptRow(cur) } : { ok: false as const, error: "没有这篇稿子" };
}
export async function restoreCamScript(db: D1Database, ws: number, id: number, now = Date.now()) {
    const r: any = await db.prepare("UPDATE cam_scripts SET deleted_at = NULL, updated_at = ?, rev = rev + 1 WHERE id = ? AND ws = ? AND deleted_at IS NOT NULL RETURNING *").bind(now, Number(id), ws).first();
    if (r)
        return { ok: true as const, script: camScriptRow(r) };
    const cur: any = await db.prepare("SELECT * FROM cam_scripts WHERE id = ? AND ws = ?").bind(Number(id), ws).first();
    return cur ? { ok: true as const, script: camScriptRow(cur) } : { ok: false as const, error: "没有这篇稿子" };
}
export async function inboxAddCamScript(db: D1Database, ws: number, b: any, source: string, now = Date.now()) {
    const f = camScriptFields(b, false);
    if (!f.ok)
        return { ok: false as const, error: f.error };
    const src = (CAM_SCRIPT_SOURCES as readonly string[]).includes(source) ? source : "boss";
    const r: any = await db.prepare("INSERT INTO cam_scripts (ws, project, title, body, status, source, video_ids, created_at, updated_at, rev) VALUES (?, ?, ?, ?, 'todo', ?, '[]', ?, ?, 1) RETURNING *")
        .bind(ws, CAM_SCRIPT_INBOX, f.v.title, f.v.body ?? "", src, now, now).first();
    return { ok: true as const, script: camScriptRow(r) };
}
export async function linkVideoToCamScript(db: D1Database, ws: number, scriptId: number, videoId: number, now = Date.now()): Promise<boolean> {
    const cur: any = await db.prepare("SELECT id, video_ids, status FROM cam_scripts WHERE id = ? AND ws = ? AND deleted_at IS NULL").bind(Number(scriptId), ws).first();
    if (!cur)
        return false;
    let vids: number[] = [];
    try {
        const v = JSON.parse(String(cur.video_ids || "[]"));
        vids = Array.isArray(v) ? v.map(Number) : [];
    }
    catch {
        vids = [];
    }
    if (!vids.includes(Number(videoId)))
        vids.push(Number(videoId));
    await db.prepare("UPDATE cam_scripts SET video_ids = ?, status = CASE WHEN status = 'todo' THEN 'recorded' ELSE status END, updated_at = ?, rev = rev + 1 WHERE id = ?").bind(JSON.stringify(vids), now, cur.id).run();
    return true;
}
export async function unlinkVideoFromCamScripts(db: D1Database, ws: number, videoId: number, now = Date.now()): Promise<number> {
    const vid = Number(videoId);
    const rs = ((await db.prepare("SELECT id, video_ids FROM cam_scripts WHERE ws = ? AND updated_at > 0 AND video_ids != '[]' AND video_ids LIKE ?").bind(ws, `%${vid}%`).all()).results || []) as any[];
    let n = 0;
    for (const r of rs) {
        let v: number[] = [];
        try {
            const x = JSON.parse(String(r.video_ids || "[]"));
            v = Array.isArray(x) ? x.map(Number) : [];
        }
        catch {
            v = [];
        }
        if (!v.includes(vid))
            continue;
        await db.prepare("UPDATE cam_scripts SET video_ids = ?, updated_at = ?, rev = rev + 1 WHERE id = ?").bind(JSON.stringify(v.filter((x) => x !== vid)), now, r.id).run();
        n++;
    }
    return n;
}
export async function purgeCamScriptsTrash(db: D1Database, now = Date.now()): Promise<number> {
    const r: any = await db.prepare("DELETE FROM cam_scripts WHERE deleted_at IS NOT NULL AND deleted_at < ?").bind(now - CAM_SCRIPT_TRASH_MS).run();
    return Number(r?.meta?.changes || 0);
}
