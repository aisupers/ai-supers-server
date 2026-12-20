import { fmtFileSize } from "../shared/fileSize";
export function gfUpNote(who: string, name: string, folder: string, size: number): string {
    return `${who} 上传了群文件「${name}」（${fmtFileSize(size)}${folder ? `，在「${folder}」里` : ""}）。AI 也能读和更新它`;
}
export const GF_KEEP_VERSIONS = 20;
export const GF_NOTIFY_EVERY_MS = 10 * 60000;
export type GfWho = {
    kind?: string;
    name?: string;
    memberId?: number | null;
};
export const gfVerOf = (md: any): number => { const n = Math.floor(Number(md?.ver)); return n >= 1 ? n : 1; };
export const gfVerKey = (verPrefix: string, id: string, ver: number) => `${verPrefix}${id}/${String(ver).padStart(6, "0")}`;
export const gfStageKey = (verPrefix: string, target: string, upId: string) => `${verPrefix}${target}/~up/${upId}`;
export const gfIdOk = (id: unknown) => typeof id === "string" && !!id && id.length <= 400 && !id.includes("/");
export const gfVerParam = (v: unknown): number | null => { const s = String(v ?? ""); if (!/^[0-9]{1,6}$/.test(s))
    return null; const n = Number(s); return n >= 1 ? n : null; };
export function gfCanModify(who: GfWho, md: any): boolean {
    if (who.kind === "boss" || who.kind === "manager")
        return true;
    const m = md || {};
    return m.uploader ? who.memberId != null && m.uploader === `m:${who.memberId}` : m.by === who.name;
}
export async function gfLockedReason(db: D1Database, ch: string, id: string): Promise<string | null> {
    try {
        const r: any = await db.prepare("SELECT 1 x FROM board_reviews WHERE file_id = ? AND channel = ? UNION ALL SELECT 1 x FROM board_reviews WHERE cover_file_id = ? AND channel = ? LIMIT 1").bind(id, ch, id, ch).first();
        if (r)
            return "这个文件交过审片，换内容会让审过的那一版对不上：请传成新文件，再交下一版审片";
        const needle = JSON.stringify(id);
        const p: any = await db.prepare("SELECT 1 x FROM board_prepubs WHERE channel = ? AND (instr(COALESCE(media, ''), ?) > 0 OR instr(COALESCE(cover, ''), ?) > 0) LIMIT 1").bind(ch, needle, needle).first();
        if (p)
            return "这个文件用在预发布里，换内容会让要发的东西对不上：请传成新文件，再改预发布";
        return null;
    }
    catch {
        return "现在查不了这个文件有没有在审片里用着，稍后再试";
    }
}
export async function bodyOf(obj: any): Promise<any> {
    const size = Number(obj?.size || 0);
    const FLS = (globalThis as any).FixedLengthStream;
    if (size > 64 * 1024 * 1024 && FLS && obj.body && typeof obj.body.pipeTo === "function") {
        const { readable, writable } = new FLS(size);
        obj.body.pipeTo(writable).catch(() => { });
        return readable;
    }
    return typeof obj.arrayBuffer === "function" ? await obj.arrayBuffer() : obj.body;
}
export type GfSwapSrc = {
    body: ArrayBuffer | Uint8Array;
    type?: string;
} | {
    key: string;
};
export type GfSwapOk = {
    ok: true;
    ver: number;
    prevVer: number;
    size: number;
    name: string;
    notify: boolean;
    pruned: number;
};
export type GfSwapErr = {
    ok: false;
    status: 404 | 409;
    error: string;
};
export async function gfSwap(bucket: R2Bucket, o: {
    curKey: string;
    verPrefix: string;
    id: string;
    src: GfSwapSrc;
    who: GfWho;
    now?: number;
    restoredFrom?: number;
}): Promise<GfSwapOk | GfSwapErr> {
    const now = o.now ?? Date.now();
    const conflict: GfSwapErr = { ok: false, status: 409, error: "别人刚更新了这个文件，刷新后再试" };
    const cur: any = await bucket.head(o.curKey);
    if (!cur)
        return { ok: false, status: 404, error: "没有这个文件" };
    const md: Record<string, string> = { ...(cur.customMetadata || {}) };
    const N = gfVerOf(md);
    const old: any = await bucket.get(o.curKey, { onlyIf: { etagMatches: cur.etag } } as any);
    if (!old || !("body" in old) || old.body == null)
        return conflict;
    const hist: Record<string, string> = { name: String(md.name || o.id.split("__").pop() || "file"), ver: String(N), at: String(Number(md.upd || md.at) || cur.uploaded?.getTime?.() || now), by: String(md.updBy || md.by || "") };
    if (md.from)
        hist.from = String(md.from);
    await bucket.put(gfVerKey(o.verPrefix, o.id, N), await bodyOf(old), { httpMetadata: cur.httpMetadata || {}, customMetadata: hist });
    let value: any, type: string;
    if ("key" in o.src) {
        const s: any = await bucket.get(o.src.key);
        if (!s)
            return { ok: false, status: 404, error: "没有这个版本" };
        value = await bodyOf(s);
        type = String(s.httpMetadata?.contentType || cur.httpMetadata?.contentType || "application/octet-stream");
    }
    else {
        value = o.src.body;
        type = String(o.src.type || cur.httpMetadata?.contentType || "application/octet-stream");
    }
    const notify = now - (Number(md.nt) || 0) >= GF_NOTIFY_EVERY_MS || o.restoredFrom != null;
    const next: Record<string, string> = { ...md, ver: String(N + 1), upd: String(now), updBy: String(o.who.name || "") };
    if (o.who.memberId != null)
        next.updM = `m:${o.who.memberId}`;
    else
        delete next.updM;
    if (o.restoredFrom != null)
        next.from = String(o.restoredFrom);
    else
        delete next.from;
    if (notify)
        next.nt = String(now);
    const put: any = await bucket.put(o.curKey, value, { httpMetadata: { contentType: type }, customMetadata: next, onlyIf: { etagMatches: cur.etag } } as any);
    if (!put)
        return conflict;
    const pruned = await gfPrune(bucket, o.verPrefix, o.id);
    return { ok: true, ver: N + 1, prevVer: N, size: Number(put.size ?? (value?.byteLength || 0)), name: String(md.name || o.id.split("__").pop() || "file"), notify, pruned };
}
async function verObjects(bucket: R2Bucket, verPrefix: string, id: string): Promise<any[]> {
    const prefix = `${verPrefix}${id}/`, out: any[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
        const l: any = await bucket.list({ prefix, cursor, include: ["customMetadata", "httpMetadata"] } as any);
        for (const x of l.objects || [])
            if (/^[0-9]{6}$/.test(String(x.key).slice(prefix.length)))
                out.push(x);
        cursor = l.truncated ? l.cursor : undefined;
        if (!cursor)
            break;
    }
    return out.sort((a, b) => Number(String(b.key).slice(prefix.length)) - Number(String(a.key).slice(prefix.length)));
}
export async function gfPrune(bucket: R2Bucket, verPrefix: string, id: string, keep = GF_KEEP_VERSIONS): Promise<number> {
    const L = await verObjects(bucket, verPrefix, id);
    const drop = L.slice(keep).map((x) => String(x.key));
    if (drop.length)
        await bucket.delete(drop);
    return drop.length;
}
export type GfVersion = {
    ver: number;
    size: number;
    at: number;
    by: string;
    from?: number;
    type: string;
};
export async function gfVersions(bucket: R2Bucket, verPrefix: string, id: string): Promise<GfVersion[]> {
    const prefix = `${verPrefix}${id}/`;
    return (await verObjects(bucket, verPrefix, id)).map((x) => {
        const m = x.customMetadata || {};
        return { ver: Number(String(x.key).slice(prefix.length)), size: Number(x.size || 0), at: Number(m.at) || x.uploaded?.getTime?.() || 0, by: String(m.by || ""), ...(m.from ? { from: Number(m.from) } : {}), type: String(x.httpMetadata?.contentType || "") };
    });
}
export async function gfDropVersions(bucket: R2Bucket, verPrefix: string, id: string): Promise<number> {
    const prefix = `${verPrefix}${id}/`;
    let n = 0, cursor: string | undefined;
    for (let page = 0; page < 10; page++) {
        const l: any = await bucket.list({ prefix, cursor } as any);
        const keys = (l.objects || []).map((x: any) => String(x.key));
        if (keys.length) {
            await bucket.delete(keys);
            n += keys.length;
        }
        cursor = l.truncated ? l.cursor : undefined;
        if (!cursor)
            break;
    }
    return n;
}
export const WS_GF_VER_SCHEMA = [
    "CREATE INDEX IF NOT EXISTS idx_board_reviews_file ON board_reviews(file_id, channel);",
    "CREATE INDEX IF NOT EXISTS idx_board_reviews_cover ON board_reviews(cover_file_id, channel);",
    "CREATE INDEX IF NOT EXISTS idx_board_prepubs_channel ON board_prepubs(channel, id);",
].join("\n");
