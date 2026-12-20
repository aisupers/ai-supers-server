import { sha256hex } from "./board";
export type CamScope = "cam" | "cam_read";
export const CAM_SCOPES: readonly CamScope[] = ["cam", "cam_read"];
export const CAM_PAIR_TTL_MS = 5 * 60000;
export const CAM_PAIR_RE = /^(?:ws(\d{1,9})_)?(cpr_[0-9a-f]{32})$/;
export const CAM_TOKEN_RE = /^(?:ws(\d{1,9})_)?(bc_[0-9a-f]{48})$/;
export const CAM_MAX_TOKENS = 10;
export const CAM_FILE_MB_INTERNAL_DEFAULT = 2048;
export const CAM_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS board_cam_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, scope TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, label TEXT, created_at INTEGER NOT NULL, last_seen_at INTEGER, revoked_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS idx_board_cam_tokens_member ON board_cam_tokens(member_id, revoked_at)",
    "CREATE TABLE IF NOT EXISTS board_cam_pairs (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, scope TEXT NOT NULL, label TEXT, code_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS idx_board_cam_pairs_member ON board_cam_pairs(member_id, used_at)",
    "CREATE TABLE IF NOT EXISTS board_cam_files (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, token_id INTEGER, r2_key TEXT NOT NULL UNIQUE, upload_id TEXT, name TEXT NOT NULL, ext TEXT NOT NULL, shot_date TEXT NOT NULL, size INTEGER NOT NULL, duration_sec INTEGER, script_title TEXT, script_key TEXT, status TEXT NOT NULL DEFAULT 'uploading', created_at INTEGER NOT NULL, done_at INTEGER, local_path TEXT, local_synced_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS idx_board_cam_files_date ON board_cam_files(status, shot_date, id)",
    "CREATE INDEX IF NOT EXISTS idx_board_cam_files_local ON board_cam_files(status, local_synced_at)",
];
const ensured = new Set<number>();
export async function ensureCamTables(db: D1Database, ws: number): Promise<void> {
    if (ensured.has(ws || 0))
        return;
    for (const s of CAM_SCHEMA)
        await db.prepare(s).run();
    await db.prepare("ALTER TABLE board_cam_tokens ADD COLUMN src_key_hash TEXT").run().catch(() => { });
    await db.prepare("ALTER TABLE board_cam_files ADD COLUMN note TEXT").run().catch(() => { });
    await db.prepare("ALTER TABLE board_cam_files ADD COLUMN note_at INTEGER").run().catch(() => { });
    await db.prepare("CREATE INDEX IF NOT EXISTS idx_board_cam_files_note ON board_cam_files(status, note_at)").run().catch(() => { });
    await db.prepare("ALTER TABLE board_cam_files ADD COLUMN cloud_deleted_at INTEGER").run().catch(() => { });
    for (const col of ["local_confirmed_at INTEGER", "restore_requested_at INTEGER", "restore_upload_id TEXT", "restore_bytes INTEGER"])
        await db.prepare(`ALTER TABLE board_cam_files ADD COLUMN ${col}`).run().catch(() => { });
    await db.prepare("CREATE INDEX IF NOT EXISTS idx_board_cam_files_restore ON board_cam_files(status, restore_requested_at)").run().catch(() => { });
    await db.prepare("ALTER TABLE board_cam_files ADD COLUMN via TEXT").run().catch(() => { });
    ensured.add(ws || 0);
}
function hex(n: number): string {
    const raw = new Uint8Array(n);
    crypto.getRandomValues(raw);
    return [...raw].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const withWs = (ws: number, s: string) => (ws ? `ws${ws}_${s}` : s);
export const normScope = (v: unknown): CamScope => (v === "cam_read" ? "cam_read" : "cam");
const cleanLabel = (v: unknown, dflt: string) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 40) || dflt;
export const CAM_SWITCH = { off: false };
export async function canPairCam(db: D1Database, who: {
    memberId?: number | null;
    kind?: string;
    ws?: number | null;
}): Promise<boolean> {
    if (CAM_SWITCH.off)
        return false;
    if (who.memberId == null || who.kind === "legacy")
        return false;
    if (who.kind === "boss")
        return true;
    if (who.ws)
        return false;
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'cam_members'").first().catch(() => null);
    try {
        const j = JSON.parse(String(r?.v || "[]"));
        return Array.isArray(j) && j.map(Number).includes(Number(who.memberId));
    }
    catch {
        return false;
    }
}
export async function newPairCode(db: D1Database, ws: number, memberId: number, scope: CamScope, label: string, now = Date.now()): Promise<{
    code: string;
    expiresAt: number;
}> {
    await ensureCamTables(db, ws);
    await db.prepare("UPDATE board_cam_pairs SET used_at = ? WHERE member_id = ? AND used_at IS NULL").bind(now, memberId).run();
    const raw = "cpr_" + hex(16), expiresAt = now + CAM_PAIR_TTL_MS;
    await db.prepare("INSERT INTO board_cam_pairs (member_id, scope, label, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(memberId, scope, cleanLabel(label, scope === "cam_read" ? "剪辑 AI（只读）" : "美颜相机"), await sha256hex(raw), now, expiresAt).run();
    return { code: withWs(ws, raw), expiresAt };
}
export async function consumePairCode(db: D1Database, ws: number, rawCode: string, device: string, now = Date.now()): Promise<{
    token: string;
    scope: CamScope;
    memberId: number;
    name: string;
} | null> {
    await ensureCamTables(db, ws);
    const row: any = await db.prepare("SELECT id, member_id, scope, label FROM board_cam_pairs WHERE code_hash = ? AND used_at IS NULL AND expires_at > ?").bind(await sha256hex(rawCode), now).first().catch(() => null);
    if (!row)
        return null;
    const r: any = await db.prepare("UPDATE board_cam_pairs SET used_at = ? WHERE id = ? AND used_at IS NULL").bind(now, Number(row.id)).run();
    if (Number(r?.meta?.changes || 0) !== 1)
        return null;
    const m: any = await db.prepare("SELECT id, name FROM board_members WHERE id = ? AND status = 'active'").bind(Number(row.member_id)).first().catch(() => null);
    if (!m)
        return null;
    const scope = normScope(row.scope);
    const token = await mintCamToken(db, ws, Number(m.id), scope, device ? `${row.label} · ${device}` : row.label, now);
    return { token, scope, memberId: Number(m.id), name: String(m.name) };
}
export async function mintCamToken(db: D1Database, ws: number, memberId: number, scope: CamScope, label: string, now = Date.now(), srcKeyHash: string | null = null): Promise<string> {
    await ensureCamTables(db, ws);
    const raw = "bc_" + hex(24);
    await db.prepare("INSERT INTO board_cam_tokens (member_id, scope, token_hash, label, created_at, last_seen_at, src_key_hash) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(memberId, scope, await sha256hex(raw), cleanLabel(label, "美颜相机"), now, now, srcKeyHash).run();
    await db.prepare(`UPDATE board_cam_tokens SET revoked_at = ? WHERE member_id = ? AND revoked_at IS NULL AND id NOT IN (SELECT id FROM board_cam_tokens WHERE member_id = ? AND revoked_at IS NULL ORDER BY id DESC LIMIT ${CAM_MAX_TOKENS})`)
        .bind(now, memberId, memberId).run();
    return withWs(ws, raw);
}
export const CAM_NOT_OPEN = "功能未开放";
export type CamWho = {
    tokenId: number;
    memberId: number;
    name: string;
    kind: string;
    scope: CamScope;
    ws: number;
};
export async function resolveCamToken(db: D1Database, ws: number, raw: string, now = Date.now()): Promise<CamWho | null> {
    await ensureCamTables(db, ws);
    const t: any = await db.prepare("SELECT t.id, t.scope, t.last_seen_at, t.src_key_hash, m.id mid, m.name, m.kind, m.key_hash FROM board_cam_tokens t JOIN board_members m ON m.id = t.member_id WHERE t.token_hash = ? AND t.revoked_at IS NULL AND m.status = 'active'")
        .bind(await sha256hex(raw)).first().catch(() => null);
    if (!t)
        return null;
    if (t.src_key_hash && t.src_key_hash !== t.key_hash)
        return null;
    if (!(await canPairCam(db, { memberId: Number(t.mid), kind: String(t.kind), ws })))
        return null;
    if (now - Number(t.last_seen_at || 0) > 60000)
        db.prepare("UPDATE board_cam_tokens SET last_seen_at = ? WHERE id = ?").bind(now, Number(t.id)).run().catch(() => { });
    return { tokenId: Number(t.id), memberId: Number(t.mid), name: String(t.name), kind: String(t.kind), scope: normScope(t.scope), ws };
}
export async function listCamTokens(db: D1Database, ws: number, memberId: number): Promise<Array<{
    id: number;
    scope: CamScope;
    label: string;
    createdAt: number;
    lastSeenAt: number | null;
}>> {
    await ensureCamTables(db, ws);
    const rs = ((await db.prepare("SELECT id, scope, label, created_at, last_seen_at FROM board_cam_tokens WHERE member_id = ? AND revoked_at IS NULL ORDER BY id DESC").bind(memberId).all()).results || []) as any[];
    return rs.map((r) => ({ id: Number(r.id), scope: normScope(r.scope), label: String(r.label || ""), createdAt: Number(r.created_at), lastSeenAt: r.last_seen_at == null ? null : Number(r.last_seen_at) }));
}
export async function revokeCamToken(db: D1Database, ws: number, memberId: number, id: number, now = Date.now()): Promise<boolean> {
    await ensureCamTables(db, ws);
    const r: any = await db.prepare("UPDATE board_cam_tokens SET revoked_at = ? WHERE id = ? AND member_id = ? AND revoked_at IS NULL").bind(now, id, memberId).run();
    return Number(r?.meta?.changes || 0) === 1;
}
export type CamQuota = {
    canUpload: boolean;
    reason: "not_open" | "full" | "read_only" | null;
    fileMaxMb: number;
    usedMb: number | null;
    capMb: number | null;
    plan: string;
};
export function camQuotaVerdict(q: {
    scope: CamScope;
    featureOn: boolean;
    fileMaxMb: number;
    usedBytes: number | null;
    capMb: number | null;
    plan: string;
}): CamQuota {
    const usedMb = q.usedBytes == null ? null : Math.round(q.usedBytes / 1048576);
    const base = { fileMaxMb: q.fileMaxMb, usedMb, capMb: q.capMb, plan: q.plan };
    if (q.scope === "cam_read")
        return { canUpload: false, reason: "read_only", ...base };
    if (!q.featureOn)
        return { canUpload: false, reason: "not_open", ...base };
    if (q.capMb != null && q.capMb > 0 && usedMb != null && usedMb >= q.capMb)
        return { canUpload: false, reason: "full", ...base };
    return { canUpload: true, reason: null, ...base };
}
export const CAM_EXTS: Record<string, string> = { mp4: "video/mp4", mov: "video/quicktime", m4v: "video/x-m4v" };
export const CAM_PART_MAX = 50 * 1024 * 1024;
export const CAM_HARD_MAX = 2 * 1024 * 1024 * 1024;
export const CAM_SCRIPT_MAX = 200000;
export function looksLikeVideo(head: Uint8Array): boolean {
    if (head.length < 8)
        return false;
    const box = String.fromCharCode(head[4], head[5], head[6], head[7]);
    return ["ftyp", "moov", "wide", "mdat", "free", "skip"].includes(box);
}
export function cleanCamName(v: unknown, ext: string): string {
    let n = String(v ?? "").split(/[\\/]/).pop()!.replace(/[\u0000-\u001f<>:"|?*]/g, "").replace(/^\.+/, "").trim();
    n = n.replace(/\.(mp4|mov|m4v)$/i, "").slice(0, 80).trim() || "视频";
    return `${n}.${ext}`;
}
export function camDate(v: unknown, now = Date.now()): string {
    const s = String(v ?? "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")))
        return s;
    return new Date(now).toISOString().slice(0, 10);
}
export function camExtOf(name: unknown, type: unknown): string | null {
    const e = (/\.([a-z0-9]{2,4})$/i.exec(String(name ?? "")) || [])[1]?.toLowerCase() || "";
    const t = String(type ?? "").toLowerCase();
    if (e && CAM_EXTS[e] && (!t || t === CAM_EXTS[e] || (t === "video/mp4" && e === "m4v")))
        return e;
    if (!e) {
        const hit = Object.entries(CAM_EXTS).find(([, ct]) => ct === t);
        if (hit)
            return hit[0];
    }
    return null;
}
export function camKey(ws: number, date: string, ext: string): string {
    const id = crypto.randomUUID();
    return `board-files/${ws ? `ws${ws}/` : ""}cam/${date}/${id}.${ext}`;
}
export const camScriptKey = (videoKey: string) => videoKey.replace(/\.[a-z0-9]+$/i, ".txt");
export const CAM_NOTE_MAX = 2000;
export function cleanCamNote(v: unknown): string {
    return String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, CAM_NOTE_MAX);
}
export const camNoteName = (videoName: string) => videoName.replace(/\.[a-z0-9]+$/i, "") + ".note.txt";
export function camListRow(r: any, origin: string) {
    const gone = r.cloud_deleted_at != null;
    return {
        id: Number(r.id), date: String(r.shot_date), durationSec: r.duration_sec == null ? null : Number(r.duration_sec),
        name: String(r.name), size: Number(r.size), sizeMb: Math.round(Number(r.size) / 1048576 * 10) / 10, scriptTitle: r.script_title ? String(r.script_title) : null,
        localPath: r.local_path ? String(r.local_path) : null,
        cloudDeletedAt: gone ? Number(r.cloud_deleted_at) : null, where: gone ? "64g" : r.local_path ? "64g+cloud" : "cloud",
        localConfirmedAt: r.local_confirmed_at == null ? null : Number(r.local_confirmed_at), hasScript: !!r.script_key,
        restoreRequestedAt: r.restore_requested_at == null ? null : Number(r.restore_requested_at),
        restoring: r.restore_upload_id ? { bytes: Number(r.restore_bytes || 0), total: Number(r.size) } : null,
        url: gone ? null : `${origin}/api/board/cam/file/${Number(r.id)}`, scriptUrl: r.script_key && !gone ? `${origin}/api/board/cam/file/${Number(r.id)}?script=1` : null,
        note: r.note ? String(r.note) : null, noteAt: r.note_at == null ? null : Number(r.note_at),
        noteUrl: r.note ? `${origin}/api/board/cam/file/${Number(r.id)}?note=1` : null,
    };
}
export function isPrivateIpv4(h: unknown): boolean {
    const m = /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(String(h ?? ""));
    if (!m)
        return false;
    const [a, b] = [Number(m[1]), Number(m[2])];
    if ([m[1], m[2], m[3], m[4]].some((x) => Number(x) > 255))
        return false;
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}
export const CAM_LAN_STALE_MS = 30 * 60000;
export const CAM_LAN_TICKET_TTL_S = 15 * 60;
export async function mintLanTicket(secret: string, memberId: number, tokenId: number, size: number, nowS = Math.floor(Date.now() / 1000)): Promise<string> {
    const { hmacHex } = await import("./board");
    const body = `${memberId}.${tokenId}.${Math.floor(size)}.${nowS + CAM_LAN_TICKET_TTL_S}`;
    return `lt1.${body}.${await hmacHex(secret, "cam-lan:" + body)}`;
}
export async function checkLanTicket(secret: string, ticket: string, nowS = Math.floor(Date.now() / 1000)): Promise<{
    memberId: number;
    tokenId: number;
    size: number;
    exp: number;
} | null> {
    const m = /^lt1\.(\d+)\.(\d+)\.(\d+)\.(\d+)\.([0-9a-f]{64})$/.exec(String(ticket || ""));
    if (!m || !secret)
        return null;
    const exp = Number(m[4]);
    if (exp < nowS || exp > nowS + CAM_LAN_TICKET_TTL_S + 60)
        return null;
    const { hmacHex } = await import("./board");
    const want = await hmacHex(secret, `cam-lan:${m[1]}.${m[2]}.${m[3]}.${m[4]}`);
    let diff = want.length ^ m[5].length;
    for (let i = 0; i < want.length; i++)
        diff |= want.charCodeAt(i) ^ m[5].charCodeAt(i);
    if (diff)
        return null;
    return { memberId: Number(m[1]), tokenId: Number(m[2]), size: Number(m[3]), exp };
}
export const CAM_LOCAL_ROOT = "D:\\美颜相机\\";
export const camLocalPathOk = (p: unknown) => { const s = String(p ?? ""); return s.startsWith(CAM_LOCAL_ROOT) && !/(^|[\\/])\.\.([\\/]|$)/.test(s) && !s.includes("\0") && !s.includes("/") && s.length <= 300; };
export const CAM_STALE_UPLOAD_MS = 24 * 3600000;
export async function sweepStaleCamUploads(db: D1Database, bucket: R2Bucket, release: ((row: {
    r2Key: string;
    uploadId: string;
}) => Promise<void>) | null, now = Date.now()): Promise<number> {
    const rs = ((await db.prepare("SELECT id, r2_key, upload_id, script_key FROM board_cam_files WHERE status = 'uploading' AND created_at < ? ORDER BY id LIMIT 50")
        .bind(now - CAM_STALE_UPLOAD_MS).all().catch(() => ({ results: [] })))?.results || []) as any[];
    let n = 0;
    for (const r of rs) {
        if (r.upload_id) {
            try {
                await bucket.resumeMultipartUpload(String(r.r2_key), String(r.upload_id)).abort();
            }
            catch { }
        }
        if (r.script_key)
            await bucket.delete(String(r.script_key)).catch(() => { });
        if (release && r.upload_id)
            await release({ r2Key: String(r.r2_key), uploadId: String(r.upload_id) }).catch(() => { });
        const u: any = await db.prepare("UPDATE board_cam_files SET status = 'aborted', done_at = ? WHERE id = ? AND status = 'uploading'").bind(now, Number(r.id)).run();
        if (Number(u?.meta?.changes || 0) === 1)
            n++;
    }
    return n;
}
export const camUpWsKey = (ws: number) => `cam_up_ws:${ws}`;
export async function markCamUploadWs(home: D1Database, ws: number): Promise<void> {
    if (!(ws > 0))
        return;
    await home.prepare("INSERT INTO board_config (k, v) VALUES (?, '1') ON CONFLICT(k) DO NOTHING").bind(camUpWsKey(ws)).run().catch(() => { });
}
export async function camSweepWorkspaces(home: D1Database): Promise<number[]> {
    const rs = ((await home.prepare("SELECT k FROM board_config WHERE k LIKE 'wsf:cam:%' AND v = 'on'").all().catch(() => ({ results: [] })))?.results || []) as any[];
    const ids = new Set<number>(), tiers: string[] = [];
    const ups = ((await home.prepare("SELECT k FROM board_config WHERE k LIKE 'cam_up_ws:%'").all().catch(() => ({ results: [] })))?.results || []) as any[];
    for (const r of ups) {
        const n = Number(String(r.k).slice("cam_up_ws:".length));
        if (n > 0)
            ids.add(n);
    }
    let all = false;
    for (const r of rs) {
        const k = String(r.k).slice("wsf:cam:".length);
        const m = /^ws:(\d+)$/.exec(k);
        if (m)
            ids.add(Number(m[1]));
        else if (k === "all")
            all = true;
        else
            tiers.push(k);
    }
    if (all || tiers.length) {
        const q = all ? home.prepare("SELECT id FROM board_workspaces WHERE status = 'active'")
            : home.prepare(`SELECT id FROM board_workspaces WHERE status = 'active' AND plan IN (${tiers.map(() => "?").join(",")})`).bind(...tiers);
        for (const w of (((await q.all().catch(() => ({ results: [] })))?.results || []) as any[]))
            ids.add(Number(w.id));
    }
    return [...ids].filter((x) => x > 0).sort((a, b) => a - b);
}
export function camCloudDeleteVerdict(row: {
    size: number;
    cloud_deleted_at?: number | null;
} | null, reported: number, cloud: {
    size: number;
} | null): {
    del: boolean;
    why: string;
} {
    if (!row)
        return { del: false, why: "no_row" };
    if (row.cloud_deleted_at != null)
        return { del: false, why: "already" };
    if (!(Number(reported) > 0) || Number(reported) !== Number(row.size))
        return { del: false, why: "local_size_mismatch" };
    if (!cloud)
        return { del: false, why: "cloud_missing" };
    if (Number(cloud.size) !== Number(row.size))
        return { del: false, why: "cloud_size_mismatch" };
    return { del: true, why: "ok" };
}
