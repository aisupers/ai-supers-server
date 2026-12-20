import { HANT_CHARS, HANT_PHRASES, HANT_AMBIGUOUS } from "./zhHantDict";
let CH: Map<string, string> | null = null;
let PH: Map<string, string> | null = null;
let MAXLEN = 1;
let AMBIG: Set<string> | null = null;
let TRAD_ONLY: Set<string> | null = null;
function load() {
    if (CH)
        return;
    AMBIG = new Set([...HANT_AMBIGUOUS]);
    CH = new Map();
    const cs = [...HANT_CHARS];
    for (let i = 0; i + 1 < cs.length; i += 2)
        CH.set(cs[i], cs[i + 1]);
    PH = new Map();
    for (const pair of HANT_PHRASES.split("|")) {
        const sp = pair.indexOf(" ");
        if (sp <= 0)
            continue;
        const k = pair.slice(0, sp);
        PH.set(k, pair.slice(sp + 1));
        MAXLEN = Math.max(MAXLEN, [...k].length);
    }
    TRAD_ONLY = new Set();
    for (const v of CH.values())
        for (const c of v)
            if (!CH.has(c))
                TRAD_ONLY.add(c);
}
const CJK = /[㐀-鿿豈-﫿]/;
function looksTraditional(s: string): boolean {
    let trad = false;
    for (const c of s) {
        if (CH!.has(c) && !AMBIG!.has(c))
            return false;
        if (TRAD_ONLY!.has(c))
            trad = true;
    }
    return trad;
}
function convertPlain(s: string): string {
    if (!s || !CJK.test(s))
        return s;
    load();
    if (looksTraditional(s))
        return s;
    const cs = [...s];
    let out = "";
    for (let i = 0; i < cs.length;) {
        let hit = false;
        if (CJK.test(cs[i])) {
            for (let n = Math.min(MAXLEN, cs.length - i); n >= 2; n--) {
                const v = PH!.get(cs.slice(i, i + n).join(""));
                if (v !== undefined) {
                    out += v;
                    i += n;
                    hit = true;
                    break;
                }
            }
        }
        if (!hit) {
            out += CH!.get(cs[i]) ?? cs[i];
            i++;
        }
    }
    return out;
}
export function toZhHant(s: string): string {
    if (!s || !CJK.test(s))
        return s;
    return s.split(/(\n)/).map((line) => line.split(/(https?:\/\/[A-Za-z0-9\-._~:/?#\[\]@!$&'()*+,;=%]+)/).map((part, i) => (i % 2 ? part : convertPlain(part))).join("")).join("");
}
export function toZhHantHtml(html: string): string {
    if (!html || !CJK.test(html))
        return html;
    return html.split(/(<[^>]*>)/).map((seg, i) => {
        if (i % 2 === 0)
            return toZhHant(seg);
        return seg.split(/((?:href|src)\s*=\s*(?:"[^"]*"|'[^']*'))/i).map((p, j) => (j % 2 ? p : toZhHant(p))).join("");
    }).join("");
}
