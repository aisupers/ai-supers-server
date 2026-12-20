import { forPerson } from "../shared/localeFallback";
import { isBlogPublicNow } from "../shared/blogVisibility";
export const HELP_ORDER = ["help-register-and-login", "help-first-steps", "help-add-an-ai", "help-install-everything", "help-linux-desktop", "help-brief-and-mention", "help-voice-and-translate",
    "help-group-files", "help-review-and-publish", "help-upgrade-and-billing", "help-troubleshooting", "help-connect-your-site", "help-plugins", "help-feishu-connect", "help-diary-groq-key", "help-player"];
export type HelpDoc = {
    slug: string;
    title: string;
    summary: string;
    body: string;
    category: string;
    updatedAt: string;
};
export function contentLang(lang: string): string {
    const l = String(lang || "").toLowerCase();
    return l === "zh" || l === "zh-hans" || l === "zh-cn" ? "zh-hans" : l === "zh-tw" || l === "zh-hk" ? "zh-hant" : l || "zh-hans";
}
export function unescapeText(t: string): string {
    return String(t || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}
function pick(b: any, mapKey: string, zh: string, en: string, lang: string): string {
    let m: Record<string, string> = {};
    try {
        m = typeof b[mapKey] === "string" ? JSON.parse(b[mapKey] || "{}") : (b[mapKey] || {});
    }
    catch { }
    const get = (l: string) => l === "zh-hans" ? String(b[zh] || m["zh-hans"] || "") : l === "en" ? String(b[en] || m.en || "") : String(m[l] || "");
    for (const l of forPerson(lang, "zh-hans")) {
        const v = get(l).trim();
        if (v)
            return v;
    }
    return "";
}
function publicNow(b: any): boolean {
    if (!b || typeof b !== "object")
        return false;
    const raw = b.publishedAt;
    const ms = raw == null || raw === "" ? null : typeof raw === "number" ? raw : Date.parse(String(raw));
    return isBlogPublicNow({ status: b.status == null ? "published" : String(b.status), publishedAt: ms == null || Number.isNaN(ms) ? null : ms, deletedAt: b.deletedAt || null });
}
export const HELP_IMG_ROOTS = ["dlxai.ai", "aisupers.app"];
export function ownImgUrl(u: string): boolean {
    try {
        const x = new URL(String(u || ""));
        if (x.protocol !== "https:")
            return false;
        const h = x.hostname.toLowerCase();
        return HELP_IMG_ROOTS.some((r) => h === r || h.endsWith("." + r));
    }
    catch {
        return false;
    }
}
export function cleanHelpBody(t: string): string {
    return String(t || "")
        .replace(/<(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
        .replace(/<(script|style|iframe|object|embed)[^>]*>/gi, "")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (m0, alt, u) => (ownImgUrl(u) ? m0 : alt ? "[" + alt + "]" : ""))
        .slice(0, 60000);
}
export const HELP_DEFAULT_CAT = "使用说明";
function catOf(b: any): string {
    const t = String(b?.tags || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean)[0] || "";
    return t.slice(0, 40) || HELP_DEFAULT_CAT;
}
function isHelpPost(b: any): boolean {
    const s = String(b?.slug || "");
    return /^[a-z0-9][a-z0-9-]{0,80}$/.test(s) && (s.startsWith("help-") || String(b?.category || "") === "help-center");
}
export function helpDocs(posts: any[], lang: string): HelpDoc[] {
    const L = contentLang(lang);
    const rank = (s: string) => { const i = HELP_ORDER.indexOf(s); return i < 0 ? 999 : i; };
    return (Array.isArray(posts) ? posts : []).filter((b) => isHelpPost(b) && publicNow(b))
        .sort((a, b) => rank(a.slug) - rank(b.slug) || String(a.publishedAt || "").localeCompare(String(b.publishedAt || "")))
        .map((b) => ({ slug: String(b.slug), title: unescapeText(pick(b, "titleTranslations", "titleZh", "titleEn", L)).slice(0, 200), summary: unescapeText(pick(b, "summaryTranslations", "summaryZh", "summaryEn", L)).slice(0, 500),
        body: cleanHelpBody(unescapeText(pick(b, "bodyTranslations", "teaserZh", "teaserEn", L))), category: catOf(b), updatedAt: String(b.updatedAt || b.publishedAt || "").slice(0, 40) }))
        .filter((d) => d.title && d.body);
}
export type HelpIndex = {
    cats: {
        name: string;
        items: {
            slug: string;
            title: string;
            summary: string;
            ver: string;
        }[];
    }[];
    ver: string;
};
export function helpIndex(docs: HelpDoc[]): HelpIndex {
    const cats: HelpIndex["cats"] = [];
    for (const d of docs) {
        let c = cats.find((x) => x.name === d.category);
        if (!c) {
            c = { name: d.category, items: [] };
            cats.push(c);
        }
        c.items.push({ slug: d.slug, title: d.title, summary: d.summary, ver: d.updatedAt });
    }
    let h = 5381;
    for (const ch of docs.map((d) => d.slug + "@" + d.updatedAt + "#" + d.title).join("|"))
        h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
    return { cats, ver: docs.length + "-" + h.toString(36) };
}
export function helpFind(docs: HelpDoc[], slug: string): HelpDoc | null {
    const s = String(slug || "").trim().toLowerCase();
    if (!s)
        return null;
    return docs.find((d) => d.slug === s) || docs.find((d) => d.slug === "help-" + s) || null;
}
export function helpSearch(docs: HelpDoc[], q: string, limit = 20) {
    const kw = String(q || "").trim().toLowerCase().split(/[\s,，、]+/).filter(Boolean).slice(0, 8);
    if (!kw.length)
        return [];
    const hits: {
        slug: string;
        title: string;
        summary: string;
        category: string;
        snippet: string;
        score: number;
    }[] = [];
    for (const d of docs) {
        const t = d.title.toLowerCase(), s = d.summary.toLowerCase(), b = d.body.toLowerCase();
        if (!kw.every((k) => t.includes(k) || s.includes(k) || b.includes(k) || d.slug.includes(k)))
            continue;
        const score = kw.reduce((n, k) => n + (t.includes(k) ? 10 : 0) + (s.includes(k) ? 3 : 0) + (b.includes(k) ? 1 : 0), 0);
        const line = d.body.split("\n").map((l) => l.replace(/[#>*`|]/g, "").trim()).find((l) => l && kw.some((k) => l.toLowerCase().includes(k))) || "";
        hits.push({ slug: d.slug, title: d.title, summary: d.summary, category: d.category, snippet: line.slice(0, 140), score });
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, limit).map(({ score, ...x }) => x);
}
export function helpPublicDoc(d: HelpDoc) {
    return { slug: d.slug, title: d.title, summary: d.summary, body: d.body, category: d.category, ver: d.updatedAt };
}
export function helpPostsVer(posts: any[]): string {
    let h = 5381;
    const src = (Array.isArray(posts) ? posts : []).filter((b) => isHelpPost(b))
        .map((b) => `${b.slug}@${b.updatedAt || ""}#${b.status || ""}#${b.publishedAt || ""}#${b.deletedAt || ""}`).sort().join("|");
    for (let k = 0; k < src.length; k++)
        h = ((h * 33) ^ src.charCodeAt(k)) >>> 0;
    return h.toString(36);
}
export function helpV2Body(posts: any[], lang: string, q: string, slug: string): {
    status: number;
    body: any;
} {
    const docs = helpDocs(posts, lang);
    if (slug) {
        const d = helpFind(docs, slug);
        return d ? { status: 200, body: { doc: helpPublicDoc(d) } } : { status: 404, body: { error: "没有这一篇", slug } };
    }
    if (q)
        return { status: 200, body: { q, items: helpSearch(docs, q) } };
    return { status: 200, body: helpIndex(docs) };
}
