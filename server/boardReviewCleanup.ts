export const REV_CLEAN_MAX_ROWS = 40;
export type RevCleanRow = {
    id: number;
    version: number | null;
    file_id: string | null;
    cover_file_id: string | null;
    status?: string | null;
    submitted_by?: number | null;
    submitted_name?: string | null;
};
export type RevCleanResult = {
    versions: number[];
    files: number;
    bytes: number;
    keptShared: string[];
    keptNotOwn: string[];
    line: string;
    more: boolean;
};
type Bucket = {
    head(k: string): Promise<any>;
    delete(k: string | string[]): Promise<any>;
};
const okId = (v: unknown) => { const s = String(v ?? ""); return s && !s.includes("/") ? s : ""; };
export function versionsLabel(vs: number[]): string {
    const a = [...new Set(vs.filter((v) => Number.isFinite(v) && v > 0))].sort((x, y) => x - y);
    const parts: string[] = [];
    for (let i = 0; i < a.length;) {
        let j = i;
        while (j + 1 < a.length && a[j + 1] === a[j] + 1)
            j++;
        parts.push(j > i ? `v${a[i]}–v${a[j]}` : `v${a[i]}`);
        i = j + 1;
    }
    return parts.join("、");
}
export function cleanupLine(vs: number[], bytes: number): string {
    if (!vs.length)
        return "";
    const mb = bytes / 1048576;
    return `${versionsLabel(vs)} 已清理，省 ${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
}
export function fileIsSubmitters(r: Pick<RevCleanRow, "submitted_by" | "submitted_name">, meta: Record<string, string> | undefined | null): boolean {
    const up = String(meta?.uploader || "");
    if (up)
        return r.submitted_by != null && up === `m:${Number(r.submitted_by)}`;
    return !!r.submitted_name && String(meta?.by || "") === String(r.submitted_name);
}
export async function cleanupOldReviewVersions(db: D1Database, bucket: Bucket, keyOf: (ch: string, id: string) => string, approved: {
    id: number;
    channel: string;
    title: string;
    version: number | null;
    file_id: string | null;
    cover_file_id: string | null;
}): Promise<RevCleanResult> {
    const out: RevCleanResult = { versions: [], files: 0, bytes: 0, keptShared: [], keptNotOwn: [], line: "", more: false };
    const ch = String(approved.channel || ""), ver = Number(approved.version) || 1;
    if (!ch || ver <= 1)
        return out;
    const all = ((await db.prepare("SELECT id, version, file_id, cover_file_id, status, submitted_by, submitted_name FROM board_reviews WHERE channel = ? AND title = ? AND id < ? AND version < ? AND status != 'approved' AND (file_id != '' OR cover_file_id IS NOT NULL) ORDER BY version, id LIMIT ?")
        .bind(ch, approved.title, Number(approved.id), ver, REV_CLEAN_MAX_ROWS + 1).all()).results || []) as RevCleanRow[];
    if (!all.length)
        return out;
    out.more = all.length > REV_CLEAN_MAX_ROWS;
    const rows = all.slice(0, REV_CLEAN_MAX_ROWS);
    const ids = rows.map((r) => Number(r.id));
    const keepAlways = new Set([okId(approved.file_id), okId(approved.cover_file_id)].filter(Boolean));
    const inList = ids.map(() => "?").join(",");
    const used = async (fid: string): Promise<boolean> => {
        if (keepAlways.has(fid))
            return true;
        const r1: any = await db.prepare(`SELECT 1 x FROM board_reviews WHERE (file_id = ? OR cover_file_id = ?) AND id NOT IN (${inList}) LIMIT 1`).bind(fid, fid, ...ids).first();
        if (r1)
            return true;
        const r2: any = await db.prepare("SELECT 1 x FROM board_prepubs WHERE channel = ? AND (instr(COALESCE(media, ''), ?) > 0 OR instr(COALESCE(cover, ''), ?) > 0) LIMIT 1").bind(ch, fid, fid).first().catch((e: unknown) => {
            return /no such table/i.test(String((e as any)?.message || e)) ? null : { x: 1 };
        });
        if (r2)
            return true;
        const r3: any = await db.prepare("SELECT 1 x FROM board_message_files WHERE key IN (?, ?) LIMIT 1").bind(keyOf(ch, fid), fid).first().catch((e: unknown) => (/no such table/i.test(String((e as any)?.message || e)) ? null : { x: 1 }));
        return !!r3;
    };
    const plan = new Map<string, {
        key: string;
        size: number;
        exists: boolean;
    }>();
    const shared = new Set<string>(), notOwn = new Set<string>();
    for (const r of rows)
        for (const fid of [okId(r.file_id), okId(r.cover_file_id)]) {
            if (!fid || plan.has(fid) || shared.has(fid) || notOwn.has(fid))
                continue;
            if (await used(fid)) {
                shared.add(fid);
                continue;
            }
            const key = keyOf(ch, fid);
            const h: any = await bucket.head(key);
            if (h && !fileIsSubmitters(r, h.customMetadata)) {
                notOwn.add(fid);
                continue;
            }
            plan.set(fid, { key, size: Number(h?.size || 0), exists: !!h });
        }
    const vidGone = (r: RevCleanRow) => { const f = okId(r.file_id); return !!f && plan.has(f); };
    out.versions = rows.filter(vidGone).map((r) => Number(r.version) || 1);
    out.keptShared = [...shared];
    out.keptNotOwn = [...notOwn];
    out.bytes = [...plan.values()].reduce((s, p) => s + (p.exists ? p.size : 0), 0);
    out.line = cleanupLine(out.versions, out.bytes);
    if (!plan.size)
        return out;
    if (out.line)
        await db.prepare("UPDATE board_reviews SET decided_note = CASE WHEN decided_note IS NULL OR decided_note = '' THEN ? ELSE decided_note || char(10) || ? END WHERE id = ?").bind(out.line, out.line, Number(approved.id)).run();
    for (const p of plan.values())
        if (p.exists) {
            await bucket.delete(p.key);
            out.files++;
        }
    for (const r of rows) {
        const f = okId(r.file_id), cv = okId(r.cover_file_id);
        const dropF = !!f && plan.has(f), dropC = !!cv && plan.has(cv);
        if (!dropF && !dropC)
            continue;
        await db.prepare(`UPDATE board_reviews SET ${[dropF ? "file_id = ''" : "", dropC ? "cover_file_id = NULL" : ""].filter(Boolean).join(", ")} WHERE id = ?`).bind(Number(r.id)).run();
    }
    return out;
}
export async function supersedeOlderReviews(db: D1Database, channel: string, title: string, newerId: number, newerVersion: number, now = Date.now()): Promise<number> {
    const r: any = await db.prepare("UPDATE board_reviews SET status = 'superseded', decided_name = '系统', decided_at = ?, decided_note = ? WHERE channel = ? AND title = ? AND id < ? AND status = 'pending'").bind(now, `已被 v${newerVersion} 取代`, channel, title, newerId).run();
    return Number(r?.meta?.changes || 0);
}
