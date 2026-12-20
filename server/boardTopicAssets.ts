import { tpClean, type TpRes } from "./boardTopics";
import { tpaKeyOk } from "./boardTopicAuto";
type Row = Record<string, any>;
const ok = (body: any): TpRes => ({ status: 200, body });
const err = (status: number, error: string): TpRes => ({ status, body: { error } });
export const TPA_ASSET_SUBFOLDERS = ["原视频", "素材", "文案", "成片"] as const;
export const TPA_ASSET_KINDS = ["video", "image", "doc", "other"] as const;
export const TPA_ASSET_PENDING_MAX = 200;
export function tpaFolderName(id: number, title: string): string {
    const t = tpClean(title, 60).replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim() || "未命名";
    return `${id}-${t}`;
}
function guessKind(name: string): typeof TPA_ASSET_KINDS[number] {
    const ext = (String(name || "").split(".").pop() || "").toLowerCase();
    if (["mp4", "mov", "m4v", "avi", "mkv"].includes(ext))
        return "video";
    if (["jpg", "jpeg", "png", "webp", "gif", "heic"].includes(ext))
        return "image";
    if (["doc", "docx", "txt", "md", "pdf"].includes(ext))
        return "doc";
    return "other";
}
export async function tpaAssetsQueue(db: D1Database, t: Row, now: number): Promise<{
    folder: string;
    queued: number;
} | null> {
    if (t.asset_folder)
        return null;
    const folder = tpaFolderName(Number(t.id), String(t.title || ""));
    await db.prepare("UPDATE board_topics SET asset_folder = ? WHERE id = ?").bind(folder, Number(t.id)).run();
    const refs = (() => { try {
        const j = JSON.parse(t.refs || "[]");
        return Array.isArray(j) ? j : [];
    }
    catch {
        return [];
    } })();
    const files = (() => { try {
        const j = JSON.parse(t.files || "[]");
        return Array.isArray(j) ? j : [];
    }
    catch {
        return [];
    } })();
    const stmts: any[] = [];
    for (const r of refs.slice(0, 50)) {
        const url = String(r?.url || "");
        if (!/^https?:\/\//i.test(url))
            continue;
        stmts.push(db.prepare("INSERT INTO board_topic_assets (topic_id, kind, subfolder, source_url, status, created_at, updated_at) VALUES (?, 'video', '原视频', ?, 'pending', ?, ?)")
            .bind(Number(t.id), tpClean(url, 1000), now, now));
    }
    for (const f of files.slice(0, 50)) {
        const ch = String(f?.ch || ""), id = String(f?.id || "");
        if (!ch || !id)
            continue;
        stmts.push(db.prepare("INSERT INTO board_topic_assets (topic_id, kind, subfolder, gf_channel, gf_id, filename, status, created_at, updated_at) VALUES (?, ?, '素材', ?, ?, ?, 'pending', ?, ?)")
            .bind(Number(t.id), guessKind(f?.name), ch, id, tpClean(f?.name, 200) || null, now, now));
    }
    for (let i = 0; i < stmts.length; i += 50)
        await db.batch(stmts.slice(i, i + 50));
    return { folder, queued: stmts.length };
}
export async function tpaAssetsPending(db: D1Database, secret: string | undefined, given: string | undefined): Promise<TpRes> {
    if (!secret)
        return err(503, "推送接口没开（没配 TP_INGEST_KEY）");
    if (!(await tpaKeyOk(String(given || ""), String(secret))))
        return err(401, "钥匙不对");
    const rows = (((await db.prepare("SELECT a.id, a.topic_id, a.kind, a.subfolder, a.source_url, a.gf_channel, a.gf_id, a.filename, t.asset_folder FROM board_topic_assets a JOIN board_topics t ON t.id = a.topic_id WHERE a.status = 'pending' ORDER BY a.id LIMIT " + TPA_ASSET_PENDING_MAX).all()).results || []) as Row[]);
    return ok({ items: rows.map((r) => ({
            id: r.id, topicId: r.topic_id, folder: r.asset_folder, subfolder: r.subfolder, kind: r.kind,
            sourceUrl: r.source_url || null, groupFile: r.gf_channel ? { ch: r.gf_channel, id: r.gf_id } : null, filename: r.filename || null,
        })) });
}
export async function tpaAssetsReport(db: D1Database, secret: string | undefined, given: string | undefined, b: Row, now: number): Promise<TpRes> {
    if (!secret)
        return err(503, "推送接口没开（没配 TP_INGEST_KEY）");
    if (!(await tpaKeyOk(String(given || ""), String(secret))))
        return err(401, "钥匙不对");
    const id = Number(b?.id);
    if (!Number.isInteger(id) || id <= 0)
        return err(400, "id 不对");
    const status = String(b?.status || "");
    if (!["done", "failed"].includes(status))
        return err(400, "status 只能是 done / failed");
    const filename = tpClean(b?.filename, 200) || null;
    const error = tpClean(b?.error, 300) || null;
    const r: any = await db.prepare("UPDATE board_topic_assets SET status = ?, filename = COALESCE(?, filename), error = ?, updated_at = ? WHERE id = ? AND status = 'pending'")
        .bind(status, filename, error, now, id).run();
    if (!Number(r?.meta?.changes || 0))
        return err(404, "没有这条待下载记录（可能已经处理过了）");
    return ok({ ok: true });
}
export async function tpaAssetFile(db: D1Database, secret: string | undefined, given: string | undefined, assetId: number): Promise<{
    ch: string;
    id: string;
} | null | TpRes> {
    if (!secret)
        return err(503, "推送接口没开（没配 TP_INGEST_KEY）");
    if (!(await tpaKeyOk(String(given || ""), String(secret))))
        return err(401, "钥匙不对");
    const row: any = await db.prepare("SELECT gf_channel, gf_id FROM board_topic_assets WHERE id = ? AND status = 'pending'").bind(assetId).first();
    if (!row || !row.gf_channel)
        return null;
    return { ch: String(row.gf_channel), id: String(row.gf_id) };
}
export async function tpaAssetsList(db: D1Database, topicId: number): Promise<Row[]> {
    return (((await db.prepare("SELECT id, kind, subfolder, source_url, filename, status, error, created_at FROM board_topic_assets WHERE topic_id = ? ORDER BY subfolder, id").bind(topicId).all()).results || []) as Row[]);
}
