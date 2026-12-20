import { WS_STORAGE_CAP_MB_DEFAULT, WS_UPLOADS_PER_HOUR_DEFAULT } from "./boardWsStorage";
export const LEARN_PREFIX = "board-learn/";
export const LEARN_MANIFEST_KEY = LEARN_PREFIX + "manifest.json";
export type LearnKind = "audio" | "video" | "pdf" | "epub";
export type LearnItem = {
    file: string;
    title: string;
    seconds: number;
    likes?: number | null;
    transcriptFile?: string | null;
    kind?: LearnKind;
};
export function learnKind(f: string): LearnKind {
    const e = (String(f).match(/\.([A-Za-z0-9]+)$/) || [])[1]?.toLowerCase() || "";
    return e === "pdf" ? "pdf" : e === "epub" ? "epub" : e === "mp4" || e === "mov" || e === "m4v" ? "video" : "audio";
}
export type LearnCategory = {
    category: string;
    title: string;
    items: LearnItem[];
};
export const LEARN_MEMBERS: readonly number[] = [1];
export function learnCan(who: {
    memberId?: number | null;
    ws?: number | null;
    kind?: string;
    noInternal?: boolean;
    projectId?: number | null;
} | null | undefined): boolean {
    if (!who || who.ws || who.memberId == null || who.noInternal || who.projectId)
        return false;
    return who.kind === "boss" && LEARN_MEMBERS.includes(Number(who.memberId));
}
export const LEARN_GRANTS_KEY = "learn_grants";
export type LearnGrant = {
    ws: number | null;
    memberId: number;
    cats: string[];
};
export function learnGrantsParse(raw: unknown): LearnGrant[] {
    let v: unknown = raw;
    if (typeof v === "string") {
        try {
            v = JSON.parse(v);
        }
        catch {
            return [];
        }
    }
    if (!Array.isArray(v))
        return [];
    const out: LearnGrant[] = [];
    for (const g of v) {
        if (!g || typeof g !== "object")
            continue;
        const ws = (g as any).ws == null ? null : Number((g as any).ws), mid = Number((g as any).memberId);
        if ((ws !== null && !(Number.isInteger(ws) && ws > 0)) || !(Number.isInteger(mid) && mid > 0))
            continue;
        const cats = (Array.isArray((g as any).cats) ? (g as any).cats : []).map((x: unknown) => String(x ?? "").trim()).filter((x: string) => x && x.length <= 100);
        if (cats.length)
            out.push({ ws, memberId: mid, cats: [...new Set<string>(cats)].slice(0, 50) });
    }
    return out;
}
type LearnWho = {
    memberId?: number | null;
    ws?: number | null;
    kind?: string;
    noInternal?: boolean;
    projectId?: number | null;
    xg?: boolean;
    hqp?: number | null;
} | null | undefined;
export function learnScope(who: LearnWho, grants: LearnGrant[]): "all" | Set<string> | null {
    if (learnCan(who))
        return "all";
    if (!who || who.memberId == null)
        return null;
    if ((who as any).xg || (who as any).hqp || (who as any).hqpDm || who.projectId)
        return null;
    const ws = who.ws ? Number(who.ws) : null;
    if (ws !== null && who.kind !== "boss")
        return null;
    const g = grants.find((x) => x.ws === ws && x.memberId === Number(who.memberId));
    return g ? new Set(g.cats) : null;
}
export function learnScoped(cats: LearnCategory[], scope: "all" | Set<string> | null): LearnCategory[] {
    if (scope === "all")
        return cats;
    if (!scope)
        return [];
    return cats.filter((c) => scope.has(c.category));
}
export function learnFileOk(f: unknown): f is string {
    const s = String(f ?? "");
    if (!s || s.length > 200 || s.includes("\\") || s.includes("\0"))
        return false;
    const segs = s.split("/");
    if (segs.length < 1 || segs.length > 2)
        return false;
    return segs.every((g) => !!g && g !== "." && g !== ".." && !g.startsWith("."));
}
export function learnClean(raw: unknown): LearnCategory[] {
    if (!Array.isArray(raw))
        return [];
    const out: LearnCategory[] = [];
    for (const c of raw) {
        if (!c || typeof c !== "object")
            continue;
        const category = String((c as any).category || "").trim();
        if (!category)
            continue;
        const items: LearnItem[] = [];
        for (const it of Array.isArray((c as any).items) ? (c as any).items : []) {
            if (!it || !learnFileOk(it.file))
                continue;
            const tf = it.transcriptFile && learnFileOk(it.transcriptFile) ? String(it.transcriptFile) : null;
            const likes = Number(it.likes);
            items.push({ file: String(it.file), title: String(it.title || it.file).slice(0, 200), seconds: Math.max(0, Math.round(Number(it.seconds) || 0)), likes: Number.isFinite(likes) && likes > 0 ? likes : null, transcriptFile: tf, kind: learnKind(String(it.file)) });
        }
        out.push({ category, title: String((c as any).title || category).slice(0, 100), items });
    }
    return out;
}
export function learnFind(cats: LearnCategory[], f: string, kind: "audio" | "text"): LearnItem | null {
    for (const c of cats)
        for (const it of c.items)
            if ((kind === "audio" ? it.file : it.transcriptFile) === f)
                return it;
    return null;
}
export const LEARN_SERVE_TYPES: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", pdf: "application/pdf", epub: "application/epub+zip" };
export const learnKey = (f: string) => LEARN_PREFIX + f;
export const LEARN_UPLOAD_TYPES: Record<string, string> = {
    mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg",
    mp4: "video/mp4", mov: "video/quicktime", pdf: "application/pdf", epub: "application/epub+zip",
};
export function learnMagicOk(ext: string, head: Uint8Array): boolean {
    const a = (i: number, n: number) => String.fromCharCode(...head.subarray(i, i + n));
    if (ext === "pdf")
        return a(0, 5) === "%PDF-";
    if (ext === "epub")
        return a(0, 4) === "PK\x03\x04" && a(30, 28) === "mimetypeapplication/epub+zip";
    if (ext === "mp4")
        return a(4, 4) === "ftyp";
    if (ext === "mov")
        return ["ftyp", "moov", "wide", "mdat", "free", "skip", "pnot"].includes(a(4, 4));
    return true;
}
export const LEARN_UPLOAD_MAX = 95 * 1024 * 1024;
export const LEARN_UPLOADS_PER_DAY = WS_UPLOADS_PER_HOUR_DEFAULT;
export const LEARN_STORAGE_CAP_BYTES = WS_STORAGE_CAP_MB_DEFAULT * 1024 * 1024;
const LEARN_LIST_PAGES_MAX = 20;
export async function learnStoredBytes(bucket: R2Bucket): Promise<number> {
    let total = 0, pages = 0, cursor: string | undefined;
    do {
        if (++pages > LEARN_LIST_PAGES_MAX)
            return Infinity;
        const l: any = await bucket.list({ prefix: LEARN_PREFIX, cursor, limit: 1000 } as any);
        for (const o of l.objects || [])
            total += Number(o.size || 0);
        cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
    return total;
}
export async function learnManifestUpdate<T>(bucket: R2Bucket, mutate: (cats: LearnCategory[]) => {
    save: boolean;
    out: T;
}, tries = 5): Promise<{
    saved: boolean;
    out: T;
} | null> {
    for (let i = 0; i < tries; i++) {
        const o: any = await bucket.get(LEARN_MANIFEST_KEY);
        const cats = learnClean(o ? await o.json().catch(() => []) : []);
        const r = mutate(cats);
        if (!r.save)
            return { saved: false, out: r.out };
        const put = await bucket.put(LEARN_MANIFEST_KEY, JSON.stringify(cats, null, 1), { httpMetadata: { contentType: "application/json" }, ...(o?.etag ? { onlyIf: { etagMatches: o.etag } } : {}) } as any);
        if (put)
            return { saved: true, out: r.out };
    }
    return null;
}
export function learnFolderName(raw: unknown): string | null {
    const s = String(raw ?? "").normalize("NFC").trim();
    if (!s || s.length > 40 || s.startsWith("."))
        return null;
    return /^[\p{L}\p{N} _\-·.()（）]+$/u.test(s) ? s : null;
}
export function learnUploadName(raw: unknown): {
    ext: string;
    title: string;
} | null {
    const s = String(raw ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, "").trim();
    const m = s.match(/^(.*)\.([A-Za-z0-9]{2,5})$/);
    if (!m)
        return null;
    const ext = m[2].toLowerCase();
    if (!LEARN_UPLOAD_TYPES[ext])
        return null;
    const title = (m[1].split(/[\\/]/).pop() || "").trim().slice(0, 100) || "未命名";
    return { ext, title };
}
export function learnNewFile(folder: string, ext: string, now = Date.now(), rnd = Math.random()): string {
    return `${folder}/${now.toString(36)}-${Math.floor(rnd * 36 ** 6).toString(36).padStart(6, "0")}.${ext}`;
}
