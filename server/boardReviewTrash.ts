import { BOARD_STORAGE_PREFIXES } from "./board";
export const TRASH_DAYS_OPTIONS = [7, 14, 30] as const;
export const TRASH_DAYS_DEFAULT = 7;
const DAY = 86400000;
export const TRASH_AUTO_MAX = 60;
export const TRASH_SECRETARY_ID = 10;
export type TrashWho = {
    kind?: string | null;
    memberId?: number | null;
    name?: string | null;
};
type Bucket = {
    head(k: string): Promise<any>;
    get(k: string): Promise<any>;
    put(k: string, v: any, o?: any): Promise<any>;
    delete(k: string | string[]): Promise<any>;
};
export type TrashFile = {
    fid: string;
    key: string;
    tkey: string;
    size: number;
    st: "live" | "moved" | "gone" | "kept";
};
export const trashCanManage = (w: TrashWho) => w.kind === "boss" || Number(w.memberId) === TRASH_SECRETARY_ID;
export const trashCanPut = (w: TrashWho) => trashCanManage(w) || w.kind === "lead";
export const trashKeyOf = (ch: string, fid: string) => BOARD_STORAGE_PREFIXES[1] + "~trash/" + String(ch).replace(/[^a-z0-9]/gi, "_") + "/" + fid;
const okId = (v: unknown) => { const s = String(v ?? ""); return s && !s.includes("/") ? s : ""; };
export async function trashDays(db: D1Database): Promise<number> {
    const r: any = await db.prepare("SELECT v FROM board_config WHERE k = 'review_trash_days'").first().catch(() => null);
    const n = Number(r?.v);
    return (TRASH_DAYS_OPTIONS as readonly number[]).includes(n) ? n : TRASH_DAYS_DEFAULT;
}
export async function setTrashDays(db: D1Database, n: number): Promise<string | null> {
    if (!(TRASH_DAYS_OPTIONS as readonly number[]).includes(Number(n)))
        return "留存期只能选 7 / 14 / 30 天";
    await db.prepare("INSERT INTO board_config (k, v) VALUES ('review_trash_days', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(String(Number(n))).run();
    return null;
}
export function reviewFileIds(row: any): string[] {
    let imgs: any[] = [];
    try {
        imgs = JSON.parse(String(row?.images || "[]"));
    }
    catch {
        imgs = [];
    }
    return [...new Set([okId(row?.file_id), okId(row?.cover_file_id), ...(Array.isArray(imgs) ? imgs.map((x) => okId(x?.id)) : [])].filter(Boolean))];
}
const noTable = (e: unknown) => /no such (table|column)/i.test(String((e as any)?.message || e));
export async function usedByPrepub(db: D1Database, fid: string): Promise<boolean> {
    const r: any = await db.prepare("SELECT 1 x FROM board_prepubs WHERE instr(COALESCE(media, ''), ?) > 0 OR instr(COALESCE(cover, ''), ?) > 0 LIMIT 1").bind(fid, fid).first()
        .catch((e: unknown) => (noTable(e) ? null : { x: 1 }));
    return !!r;
}
async function usedElsewhere(db: D1Database, fid: string, key: string, ids: number[]): Promise<boolean> {
    const inList = ids.map(() => "?").join(",") || "NULL";
    const r1: any = await db.prepare(`SELECT 1 x FROM board_reviews WHERE (file_id = ? OR cover_file_id = ?) AND id NOT IN (${inList}) LIMIT 1`).bind(fid, fid, ...ids).first();
    if (r1)
        return true;
    const r1b: any = await db.prepare(`SELECT 1 x FROM board_reviews WHERE images IS NOT NULL AND instr(images, ?) > 0 AND id NOT IN (${inList}) LIMIT 1`).bind(fid, ...ids).first()
        .catch((e: unknown) => (noTable(e) ? null : { x: 1 }));
    if (r1b)
        return true;
    if (await usedByPrepub(db, fid))
        return true;
    const r3: any = await db.prepare("SELECT 1 x FROM board_message_files WHERE key IN (?, ?) LIMIT 1").bind(key, fid).first()
        .catch((e: unknown) => (noTable(e) ? null : { x: 1 }));
    return !!r3;
}
export async function autoTrashCandidates(db: D1Database, approved: {
    id: number;
    channel: string;
    title: string;
    topic_id?: number | null;
}): Promise<any[]> {
    const id = Number(approved.id), tid = approved.topic_id != null ? Number(approved.topic_id) : null;
    const a = ((await db.prepare("SELECT * FROM board_reviews WHERE channel = ? AND title = ? AND id < ? ORDER BY id LIMIT ?").bind(approved.channel, approved.title, id, TRASH_AUTO_MAX + 1).all()).results || []) as any[];
    const b = tid ? (((await db.prepare("SELECT * FROM board_reviews WHERE topic_id = ? AND id != ? ORDER BY id LIMIT ?").bind(tid, id, TRASH_AUTO_MAX + 1).all()).results || []) as any[])
        .filter((r) => !(String(r.channel) === String(approved.channel) && String(r.title) === String(approved.title))) : [];
    const seen = new Set<number>(), out: any[] = [];
    for (const r of [...a, ...b]) {
        if (seen.has(Number(r.id)))
            continue;
        seen.add(Number(r.id));
        let pp = false;
        for (const fid of reviewFileIds(r))
            if (await usedByPrepub(db, fid)) {
                pp = true;
                break;
            }
        if (!pp)
            out.push(r);
        if (out.length >= TRASH_AUTO_MAX)
            break;
    }
    return out;
}
export type TrashResult = {
    items: {
        trashId: number;
        reviewId: number;
        channel: string;
        title: string;
        version: number | null;
        bytes: number;
    }[];
    bytes: number;
    files: number;
    kept: number;
};
export async function trashReviews(db: D1Database, bucket: Bucket, keyOf: (ch: string, id: string) => string, rows: any[], o: {
    reason: "auto" | "manual";
    approvedId?: number | null;
    who: TrashWho;
    now?: number;
    fileMovable?: (meta: any) => boolean;
}): Promise<TrashResult> {
    const now = o.now ?? Date.now();
    const out: TrashResult = { items: [], bytes: 0, files: 0, kept: 0 };
    if (!rows.length)
        return out;
    const ids = rows.map((r) => Number(r.id));
    const taken = new Set<string>();
    for (const r of rows) {
        const ch = String(r.channel || "");
        const files: TrashFile[] = [];
        for (const fid of reviewFileIds(r)) {
            const key = keyOf(ch, fid), tkey = trashKeyOf(ch, fid);
            if (taken.has(key) || await usedElsewhere(db, fid, key, ids)) {
                files.push({ fid, key, tkey, size: 0, st: "kept" });
                out.kept++;
                continue;
            }
            const h: any = await bucket.head(key);
            if (!h) {
                files.push({ fid, key, tkey, size: 0, st: "gone" });
                continue;
            }
            if (o.fileMovable && !o.fileMovable(h.customMetadata)) {
                files.push({ fid, key, tkey, size: 0, st: "kept" });
                out.kept++;
                continue;
            }
            taken.add(key);
            files.push({ fid, key, tkey, size: Number(h.size || 0), st: "live" });
            out.bytes += Number(h.size || 0);
            out.files++;
        }
        const cm = ((await db.prepare("SELECT * FROM board_review_comments WHERE review_id = ? ORDER BY id").bind(Number(r.id)).all()).results || []) as any[];
        const bytes = files.reduce((s, f) => s + (f.st === "live" ? f.size : 0), 0);
        const ins: any = await db.prepare("INSERT INTO board_review_trash (review_id, channel, title, version, was_status, reason, approved_id, row_json, comments_json, files_json, bytes, by_member, by_name, created_at, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'trash')")
            .bind(Number(r.id), ch, String(r.title || ""), r.version != null ? Number(r.version) : null, String(r.status || ""), o.reason, o.approvedId ?? null, JSON.stringify(r), JSON.stringify(cm), JSON.stringify(files), bytes, o.who.memberId ?? null, o.who.name ?? null, now).run();
        await db.batch([
            db.prepare("DELETE FROM board_review_comments WHERE review_id = ?").bind(Number(r.id)),
            db.prepare("DELETE FROM board_reviews WHERE id = ?").bind(Number(r.id)),
        ]);
        out.items.push({ trashId: Number(ins?.meta?.last_row_id || 0), reviewId: Number(r.id), channel: ch, bytes, title: String(r.title || ""), version: r.version != null ? Number(r.version) : null });
    }
    return out;
}
async function moveObj(bucket: Bucket, from: string, to: string): Promise<boolean> {
    const obj: any = await bucket.get(from);
    if (!obj)
        return false;
    const { bodyOf } = await import("./boardFileVersions");
    await bucket.put(to, await bodyOf(obj), { httpMetadata: obj.httpMetadata, customMetadata: obj.customMetadata });
    await bucket.delete(from);
    return true;
}
export async function trashMoveSome(db: D1Database, bucket: Bucket, maxFiles = 12): Promise<number> {
    const rows = ((await db.prepare("SELECT id, files_json FROM board_review_trash WHERE state = 'trash' AND instr(files_json, '\"st\":\"live\"') > 0 ORDER BY created_at LIMIT 50").all()).results || []) as any[];
    let n = 0;
    for (const r of rows) {
        if (n >= maxFiles)
            break;
        const files = JSON.parse(String(r.files_json || "[]")) as TrashFile[];
        let changed = false;
        for (const f of files) {
            if (f.st !== "live" || n >= maxFiles)
                continue;
            f.st = (await moveObj(bucket, f.key, f.tkey)) ? "moved" : "gone";
            changed = true;
            n++;
        }
        if (changed)
            await db.prepare("UPDATE board_review_trash SET files_json = ? WHERE id = ? AND state = 'trash'").bind(JSON.stringify(files), Number(r.id)).run();
    }
    return n;
}
export async function trashPurge(db: D1Database, bucket: Bucket, now = Date.now()): Promise<number> {
    const days = await trashDays(db);
    const rows = ((await db.prepare("SELECT id, files_json FROM board_review_trash WHERE state = 'trash' AND created_at < ? ORDER BY created_at LIMIT 50").bind(now - days * DAY).all()).results || []) as any[];
    let n = 0;
    for (const r of rows) {
        const files = JSON.parse(String(r.files_json || "[]")) as TrashFile[];
        const keys: string[] = [];
        for (const f of files)
            if (f.st === "live" || f.st === "moved") {
                keys.push(f.tkey);
                if (f.st === "live")
                    keys.push(f.key);
                f.st = "gone";
            }
        if (keys.length)
            await bucket.delete(keys);
        const u: any = await db.prepare("UPDATE board_review_trash SET state = 'purged', done_at = ?, done_by = '到期自动', files_json = ? WHERE id = ? AND state = 'trash'").bind(now, JSON.stringify(files), Number(r.id)).run();
        n += Number(u?.meta?.changes || 0);
    }
    return n;
}
export async function trashList(db: D1Database, now = Date.now()) {
    const days = await trashDays(db);
    const rows = ((await db.prepare("SELECT id, review_id, channel, title, version, was_status, reason, approved_id, bytes, by_name, created_at FROM board_review_trash WHERE state = 'trash' ORDER BY created_at DESC LIMIT 300").all()).results || []) as any[];
    return { days, options: [...TRASH_DAYS_OPTIONS], items: rows.map((r) => ({ ...r, expires_at: Number(r.created_at) + days * DAY, left_days: Math.max(0, Math.ceil((Number(r.created_at) + days * DAY - now) / DAY)) })) };
}
const COL = /^[a-z_][a-z0-9_]*$/;
async function insertRow(db: D1Database, table: string, row: any) {
    const cols = Object.keys(row || {}).filter((k) => COL.test(k));
    await db.prepare(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).bind(...cols.map((k) => row[k] ?? null)).run();
}
export async function trashRestore(db: D1Database, bucket: Bucket, trashId: number, who: TrashWho, now = Date.now()): Promise<{
    ok: true;
    reviewId: number;
    title: string;
} | {
    ok: false;
    error: string;
    status: number;
}> {
    const t: any = await db.prepare("SELECT * FROM board_review_trash WHERE id = ?").bind(Number(trashId)).first();
    if (!t || t.state !== "trash")
        return { ok: false, error: t ? "这条已经恢复过或已经到期删了" : "回收站里没有这条", status: 404 };
    const exists: any = await db.prepare("SELECT 1 x FROM board_reviews WHERE id = ?").bind(Number(t.review_id)).first();
    if (exists)
        return { ok: false, error: "审片里已经有这个编号了", status: 409 };
    const lock: any = await db.prepare("UPDATE board_review_trash SET state = 'restoring' WHERE id = ? AND state = 'trash'").bind(Number(trashId)).run();
    if (Number(lock?.meta?.changes || 0) !== 1)
        return { ok: false, error: "别人正在恢复这条", status: 409 };
    const files = JSON.parse(String(t.files_json || "[]")) as TrashFile[];
    try {
        for (const f of files) {
            if (f.st !== "live" && f.st !== "moved")
                continue;
            if (await bucket.head(f.tkey))
                await moveObj(bucket, f.tkey, f.key);
            f.st = "live";
        }
        await insertRow(db, "board_reviews", JSON.parse(String(t.row_json)));
        for (const cm of JSON.parse(String(t.comments_json || "[]")))
            await insertRow(db, "board_review_comments", cm);
    }
    catch (e: any) {
        await db.prepare("UPDATE board_review_trash SET state = 'trash', files_json = ? WHERE id = ?").bind(JSON.stringify(files), Number(trashId)).run();
        return { ok: false, error: "恢复失败：" + String(e?.message || e), status: 500 };
    }
    await db.prepare("UPDATE board_review_trash SET state = 'restored', done_at = ?, done_by = ?, files_json = ? WHERE id = ?").bind(now, String(who.name || ""), JSON.stringify(files), Number(trashId)).run();
    return { ok: true, reviewId: Number(t.review_id), title: String(t.title || "") };
}
export function trashSayLine(r: TrashResult, days: number, why: string): string {
    if (!r.items.length)
        return "";
    const by = new Map<string, number[]>();
    for (const it of r.items) {
        const k = it.title;
        by.set(k, [...(by.get(k) || []), Number(it.version) || 1]);
    }
    const parts = [...by.entries()].map(([t, vs]) => `《${t}》${[...new Set(vs)].sort((a, b) => a - b).map((v) => "v" + v).join("、")}`);
    const mb = r.bytes / 1048576;
    return `审片清理（${why}）：${parts.join("；")} 共 ${r.items.length} 条进了回收站，约 ${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB，${days} 天后自动真删；要找回：审片 → 回收站（老板 / 秘书点「恢复」）。`;
}
