export const DOC_VIEW_CSP = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data: blob:; base-uri 'none'; form-action 'none'";
export type RwElement = {
    tagName: string;
    namespaceURI?: string;
    attributes: Iterable<[
        string,
        string
    ]>;
    getAttribute(name: string): string | null;
    removeAttribute(name: string): unknown;
    remove(): unknown;
    removeAndKeepContent(): unknown;
};
const SVG_NS = "http://www.w3.org/2000/svg";
const DROP = new Set(["script", "iframe", "frame", "frameset", "object", "embed", "applet", "portal", "fencedframe", "noscript", "base"]);
const UNWRAP = new Set(["form"]);
const BAD_ATTR = new Set(["action", "formaction", "ping", "target", "download", "srcdoc", "srcset", "imagesrcset", "http-equiv"]);
const SRC_ATTR = new Set(["src", "poster", "background", "lowsrc", "dynsrc", "data"]);
const GOOGLE_CSS = "https://fonts.googleapis.com/";
const squash = (v: string) => String(v || "").replace(/[\u0000- \u007f-\u009f]+/g, "").toLowerCase();
export function imgSrcOk(v: string): boolean {
    const s = squash(v);
    return s.startsWith("data:image/") || s.startsWith("blob:");
}
export function anchorOnly(v: string): boolean {
    const s = String(v ?? "").trim();
    return s.startsWith("#") && !/[\u0000-\u001f]/.test(s);
}
export function styleBad(v: string): boolean {
    const s = String(v || "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\\([0-9a-f]{1,6})\s?/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16) || 0x20)).replace(/\\(.)/g, "$1").toLowerCase();
    if (/@import|expression\s*\(|behavior\s*:|-moz-binding/.test(s))
        return true;
    for (const m of s.matchAll(/url\s*\(\s*(['"]?)([^'")]*)/g))
        if (!imgSrcOk(m[2]))
            return true;
    return /image-set\s*\(|src\s*\(/.test(s) && /https?:|\/\//.test(s);
}
export function docHtmlElement(el: RwElement): void {
    const tag = String(el.tagName || "").toLowerCase();
    const svg = el.namespaceURI === SVG_NS;
    if (DROP.has(tag)) {
        el.remove();
        return;
    }
    if (tag === "meta" && el.getAttribute("http-equiv") != null) {
        el.remove();
        return;
    }
    if (tag === "link") {
        const rel = String(el.getAttribute("rel") || "").trim().toLowerCase();
        const href = String(el.getAttribute("href") || "").trim();
        if (rel !== "stylesheet" || !href.startsWith(GOOGLE_CSS) || /[\s\\]/.test(href)) {
            el.remove();
            return;
        }
        for (const [n] of [...el.attributes])
            if (n !== "rel" && n !== "href")
                el.removeAttribute(n);
        return;
    }
    if (svg && (tag === "set" || tag === "animate" || tag === "animatetransform" || tag === "animatemotion")) {
        if (/href/i.test(String(el.getAttribute("attributeName") || el.getAttribute("attributename") || ""))) {
            el.remove();
            return;
        }
    }
    if (UNWRAP.has(tag)) {
        el.removeAndKeepContent();
        return;
    }
    for (const [rawName, value] of [...el.attributes]) {
        const n = String(rawName).toLowerCase();
        if (n.startsWith("on") || BAD_ATTR.has(n)) {
            el.removeAttribute(rawName);
            continue;
        }
        if (n === "href" || n === "xlink:href" || n.endsWith(":href")) {
            if ((svg && tag === "a") || !anchorOnly(value))
                el.removeAttribute(rawName);
            continue;
        }
        if (SRC_ATTR.has(n) && !imgSrcOk(value)) {
            el.removeAttribute(rawName);
            continue;
        }
        if (n === "style" && styleBad(value)) {
            el.removeAttribute(rawName);
            continue;
        }
    }
}
type RewriterCtor = new () => {
    on(selector: string, handlers: {
        element?: (el: any) => void;
    }): any;
    transform(r: Response): Response;
};
export async function sanitizeDocHtml(html: string, Rewriter: RewriterCtor | undefined = (globalThis as any).HTMLRewriter): Promise<string> {
    if (typeof Rewriter !== "function")
        throw new Error("HTML 清洗器不可用");
    const res = new Rewriter().on("*", { element: (el: RwElement) => docHtmlElement(el) }).transform(new Response(String(html ?? ""), { headers: { "content-type": "text/html; charset=utf-8" } }));
    return await res.text();
}
const TICKET_URL_RE = /(?:https?:\/\/[^\s<>()"'`\]]*)?\/api\/board\/[^\s<>()"'`\]]*|(?:https?:\/\/)?plugins\.dlxai\.ai\/t\/[^\s<>()"'`\]]*/gi;
export const TICKET_NOTE = "（内部链接已去掉）";
const BAD_LINK = /^(java\s*script|vb\s*script|data|file|blob|about|chrome|intent)\s*:/i;
export function cleanMarkdown(src: string): string {
    let s = String(src ?? "");
    s = s.replace(TICKET_URL_RE, TICKET_NOTE);
    s = s.replace(/!\[([^\]]*)\]\(\s*((?:[^()\s]|\([^()]*\))*)(\s+"[^"]*")?\s*\)/g, (_m, alt: string, url: string) => (imgSrcOk(url) ? `![${alt}](${url})` : alt));
    s = s.replace(/!\[([^\]]*)\]\[[^\]]*\]/g, "$1");
    s = s.replace(/(?<!!)\[([^\]]*)\]\(\s*((?:[^()\s]|\([^()]*\))*)(\s+"[^"]*")?\s*\)/g, (m, text: string, url: string) => (BAD_LINK.test(squash(url).replace(/^<|>$/g, "")) || BAD_LINK.test(String(url).trim()) ? text : m));
    s = s.replace(/^(\s{0,3}\[[^\]]+\]:\s*)(\S+)(.*)$/gm, (m, a: string, url: string) => (BAD_LINK.test(squash(url).replace(/^<|>$/g, "")) ? a.trimEnd() : m));
    s = s.replace(/<\s*(java\s*script|vb\s*script|data|file)\s*:[^>]*>/gi, "");
    return s;
}
