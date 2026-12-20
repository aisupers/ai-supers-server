export const REVIEW_TOOLS_PAGE = "自媒体/做视频工具箱";
export const REVIEW_TOOLS_MAX = 30;
export const REVIEW_TOOL_NAME_MAX = 60;
export type ToolItem = {
    name: string;
    cells: string[];
};
export type ToolCat = {
    cat: string;
    cols: string[];
    items: ToolItem[];
};
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };
export function cellText(html: string): string {
    return String(html || "")
        .replace(/<br\s*\/?>/gi, " ")
        .replace(/<[^>]*>/g, "")
        .replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (m, k: string) => {
        const kl = k.toLowerCase();
        if (kl.startsWith("#x"))
            return String.fromCodePoint(parseInt(kl.slice(2), 16));
        if (kl.startsWith("#"))
            return String.fromCodePoint(parseInt(kl.slice(1), 10));
        return ENT[kl] ?? m;
    })
        .replace(/\s+/g, " ")
        .trim();
}
export function catName(h2: string): string {
    return cellText(h2).replace(/^[一二三四五六七八九十百]+[、.．]\s*/, "").replace(/^[0-9]+[、.．)]\s*/, "").trim();
}
export function parseToolbox(html: string): ToolCat[] {
    const src = String(html || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
    const out: ToolCat[] = [];
    const re = /<h2\b[^>]*>([\s\S]*?)<\/h2>|<table\b[^>]*>([\s\S]*?)<\/table>/gi;
    let cat = "";
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
        if (m[1] != null) {
            cat = catName(m[1]);
            continue;
        }
        const rows = [...m[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => r[1]);
        let cols: string[] = [];
        const items: ToolItem[] = [];
        for (const r of rows) {
            const ths = [...r.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((x) => cellText(x[1]));
            if (ths.length && !cols.length) {
                cols = ths;
                continue;
            }
            const tds = [...r.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => cellText(x[1]));
            if (!tds.length || !tds[0])
                continue;
            items.push({ name: tds[0].slice(0, REVIEW_TOOL_NAME_MAX), cells: tds.slice(1) });
        }
        if (!items.length)
            continue;
        if (!cols.length)
            cols = ["名字", ...items[0].cells.map((_, i) => "说明 " + (i + 2))];
        const name = cat || "其他";
        const same = out.find((x) => x.cat === name && x.cols.join("\u0001") === cols.join("\u0001"));
        if (same)
            same.items.push(...items);
        else
            out.push({ cat: name, cols, items });
    }
    return out;
}
export function toolNames(cats: ToolCat[]): string[] {
    const s = new Set<string>();
    for (const c of cats)
        for (const it of c.items)
            s.add(it.name);
    return [...s];
}
export function cleanReviewTools(raw: unknown, known?: string[] | null): {
    tools: string[];
    unknown: string[];
} {
    const arr = Array.isArray(raw) ? raw : raw == null || raw === "" ? [] : String(raw).split(/[,，、]/);
    const seen = new Set<string>(), tools: string[] = [], bad: string[] = [];
    const ok = known && known.length ? new Set(known) : null;
    for (const x of arr) {
        const t = String(x ?? "").replace(/[\u0000-\u001f\u007f]/g, "").normalize("NFC").trim().slice(0, REVIEW_TOOL_NAME_MAX);
        if (!t || seen.has(t))
            continue;
        seen.add(t);
        if (ok && !ok.has(t)) {
            bad.push(t);
            continue;
        }
        if (tools.length < REVIEW_TOOLS_MAX)
            tools.push(t);
    }
    return { tools, unknown: bad };
}
export function reviewToolsOf(v: unknown): string[] {
    if (Array.isArray(v))
        return v.map(String);
    if (typeof v !== "string" || !v)
        return [];
    try {
        const j = JSON.parse(v);
        return Array.isArray(j) ? j.map(String).slice(0, REVIEW_TOOLS_MAX) : [];
    }
    catch {
        return [];
    }
}
