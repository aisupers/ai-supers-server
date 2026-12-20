import { LOCALE_CODES } from "./locales";
export const DEFAULT_LOCALE = "zh-hans";
const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
function build(locale: unknown, siteDefault: unknown, enFirst: boolean): string[] {
    const def = norm(siteDefault) || DEFAULT_LOCALE;
    const want = norm(locale) || def;
    const out: string[] = [];
    const push = (v: string) => { if (v && !out.includes(v))
        out.push(v); };
    const zhPair = (v: string) => {
        if (v === "zh-hans")
            push("zh-hant");
        if (v === "zh-hant")
            push("zh-hans");
    };
    push(want);
    zhPair(want);
    if (enFirst) {
        push("en");
        push(def);
        zhPair(def);
    }
    else {
        push(def);
        zhPair(def);
        push("en");
    }
    return out;
}
export function forContent(locale: unknown, siteDefault: unknown = DEFAULT_LOCALE): string[] {
    return build(locale, siteDefault, false);
}
export function forPerson(locale: unknown, siteDefault: unknown = DEFAULT_LOCALE): string[] {
    return build(locale, siteDefault, true);
}
export const SUPPORTED_LOCALES = LOCALE_CODES;
export function normalizeLocale(raw: unknown): string | null {
    const v = String(raw ?? "").trim().toLowerCase().replace(/_/g, "-");
    if (!v)
        return null;
    if (v === "zh" || v === "zh-cn" || v === "zh-hans" || v === "zh-sg")
        return "zh-hans";
    if (v === "zh-tw" || v === "zh-hk" || v === "zh-mo" || v === "zh-hant")
        return "zh-hant";
    const base = v.split("-")[0];
    for (const l of SUPPORTED_LOCALES)
        if (l === v || l === base)
            return l;
    return null;
}
