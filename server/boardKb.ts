export const KB_PREFIX = "board-kb/";
export const KB_BUNDLE_KEY = KB_PREFIX + "all.json";
export const KB_MEMBERS: readonly number[] = [1, 10];
export type KbKind = "md" | "txt" | "html";
export type KbFile = {
    p: string;
    t: string;
    k: KbKind;
    s: number;
    m: number;
};
export type KbBundle = {
    v: 1;
    at: number;
    files: KbFile[];
    text: Record<string, string>;
};
export function kbCan(who: {
    memberId?: number | null;
    ws?: number | null;
    kind?: string;
    noInternal?: boolean;
} | null | undefined): boolean {
    if (!who || who.ws || who.memberId == null || who.noInternal)
        return false;
    if (who.kind === "client" || who.kind === "legacy")
        return false;
    return KB_MEMBERS.includes(Number(who.memberId));
}
export function kbKind(p: string): KbKind | null {
    const e = (String(p).match(/\.([A-Za-z0-9]+)$/) || [])[1]?.toLowerCase();
    return e === "md" || e === "markdown" ? "md" : e === "txt" ? "txt" : e === "html" || e === "htm" ? "html" : null;
}
export function kbPathOk(p: unknown): p is string {
    const s = String(p ?? "");
    if (!s || s.length > 400 || s.includes("\\") || /[\u0000-\u001f]/.test(s))
        return false;
    const segs = s.split("/");
    if (segs.length > 8 || !segs.every((g) => !!g && g !== "." && g !== ".." && !g.startsWith(".")))
        return false;
    return kbKind(s) != null;
}
export function kbClean(raw: any): KbBundle {
    const text: Record<string, string> = {};
    const files: KbFile[] = [];
    const src = raw && typeof raw === "object" && raw.text && typeof raw.text === "object" ? raw.text : {};
    for (const f of Array.isArray(raw?.files) ? raw.files : []) {
        if (!f || !kbPathOk(f.p) || typeof src[f.p] !== "string" || text[f.p] != null)
            continue;
        text[f.p] = src[f.p];
        files.push({ p: f.p, t: String(f.t || f.p.split("/").pop()).slice(0, 200), k: kbKind(f.p)!, s: Math.max(0, Number(f.s) || 0), m: Math.max(0, Number(f.m) || 0) });
    }
    files.sort((a, b) => a.p.localeCompare(b.p, "zh"));
    return { v: 1, at: Number(raw?.at) || 0, files, text };
}
export function kbSearch(b: KbBundle, q: string, limit = 50): {
    p: string;
    t: string;
    n: number;
    snip: string;
}[] {
    const words = String(q || "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
    if (!words.length)
        return [];
    const out: {
        p: string;
        t: string;
        n: number;
        snip: string;
        score: number;
    }[] = [];
    for (const f of b.files) {
        const title = (f.t + " " + f.p).toLowerCase(), body = (b.text[f.p] || "").toLowerCase();
        let ok = true, n = 0, inTitle = 0;
        for (const w of words) {
            const t = title.includes(w), c = count(body, w);
            if (!t && !c) {
                ok = false;
                break;
            }
            if (t)
                inTitle++;
            n += c;
        }
        if (!ok)
            continue;
        const i = body.indexOf(words[0]);
        const raw = b.text[f.p] || "";
        const snip = i < 0 ? raw.slice(0, 80) : (i > 40 ? "…" : "") + raw.slice(Math.max(0, i - 40), i + words[0].length + 40) + (i + words[0].length + 40 < raw.length ? "…" : "");
        out.push({ p: f.p, t: f.t, n, snip: snip.replace(/\s+/g, " ").trim(), score: inTitle * 1000 + Math.min(n, 999) });
    }
    out.sort((a, b2) => b2.score - a.score || a.p.localeCompare(b2.p, "zh"));
    return out.slice(0, limit).map(({ score, ...r }) => r);
}
function count(s: string, w: string): number {
    let n = 0, i = 0;
    while ((i = s.indexOf(w, i)) >= 0 && n < 999) {
        n++;
        i += w.length;
    }
    return n;
}
