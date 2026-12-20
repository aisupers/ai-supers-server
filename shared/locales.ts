export type LocaleCode = "zh-hans" | "zh-hant" | "en" | "es" | "vi" | "ko" | "ja";
export type SiteLocaleCode = LocaleCode | "cs" | "da" | "de" | "el" | "fr" | "hi" | "hu" | "id" | "it" | "nb" | "nl" | "pl" | "pt" | "ro" | "ru" | "sk" | "sl" | "sq" | "sr" | "sv" | "th" | "tr" | "uk";
export type LocaleDef<C extends string = LocaleCode> = {
    code: C;
    prefix: string;
    hreflang: string;
    label: string;
    labelZh: string;
    countries: string[];
};
export const DEFAULT_LOCALE: LocaleCode = "zh-hans";
export const LOCALES: LocaleDef[] = [
    { code: "zh-hans", prefix: "", hreflang: "zh-Hans", label: "简体中文", labelZh: "中文简体", countries: ["CN", "SG", "MY"] },
    { code: "zh-hant", prefix: "zh-hant", hreflang: "zh-Hant", label: "繁體中文", labelZh: "中文繁体", countries: ["TW", "HK", "MO"] },
    { code: "en", prefix: "en", hreflang: "en", label: "English", labelZh: "英文", countries: ["US", "GB", "CA", "AU", "NZ", "IE", "IN", "PH", "ZA"] },
    { code: "es", prefix: "es", hreflang: "es", label: "Español", labelZh: "西班牙语", countries: ["ES", "MX", "AR", "CO", "CL", "PE", "VE", "EC", "GT", "DO"] },
    { code: "vi", prefix: "vi", hreflang: "vi", label: "Tiếng Việt", labelZh: "越南语", countries: ["VN"] },
    { code: "ko", prefix: "ko", hreflang: "ko", label: "한국어", labelZh: "韩语", countries: ["KR"] },
    { code: "ja", prefix: "ja", hreflang: "ja", label: "日本語", labelZh: "日语", countries: ["JP"] },
];
export const LOCALE_CODES = LOCALES.map((l) => l.code);
export const SITE_LOCALES: LocaleDef<SiteLocaleCode>[] = [
    ...LOCALES,
    { code: "cs", prefix: "cs", hreflang: "cs", label: "Čeština", labelZh: "捷克语", countries: ["CZ"] },
    { code: "da", prefix: "da", hreflang: "da", label: "Dansk", labelZh: "丹麦语", countries: ["DK"] },
    { code: "de", prefix: "de", hreflang: "de", label: "Deutsch", labelZh: "德语", countries: ["DE", "AT", "CH", "LI"] },
    { code: "el", prefix: "el", hreflang: "el", label: "Ελληνικά", labelZh: "希腊语", countries: ["GR", "CY"] },
    { code: "fr", prefix: "fr", hreflang: "fr", label: "Français", labelZh: "法语", countries: ["FR", "BE", "LU", "MC", "SN", "CI"] },
    { code: "hi", prefix: "hi", hreflang: "hi", label: "हिन्दी", labelZh: "印地语", countries: [] },
    { code: "hu", prefix: "hu", hreflang: "hu", label: "Magyar", labelZh: "匈牙利语", countries: ["HU"] },
    { code: "id", prefix: "id", hreflang: "id", label: "Bahasa Indonesia", labelZh: "印尼语", countries: ["ID"] },
    { code: "it", prefix: "it", hreflang: "it", label: "Italiano", labelZh: "意大利语", countries: ["IT", "SM"] },
    { code: "nb", prefix: "nb", hreflang: "nb", label: "Norsk bokmål", labelZh: "挪威语", countries: ["NO"] },
    { code: "nl", prefix: "nl", hreflang: "nl", label: "Nederlands", labelZh: "荷兰语", countries: ["NL"] },
    { code: "pl", prefix: "pl", hreflang: "pl", label: "Polski", labelZh: "波兰语", countries: ["PL"] },
    { code: "pt", prefix: "pt", hreflang: "pt", label: "Português", labelZh: "葡萄牙语", countries: ["BR", "PT", "AO", "MZ"] },
    { code: "ro", prefix: "ro", hreflang: "ro", label: "Română", labelZh: "罗马尼亚语", countries: ["RO", "MD"] },
    { code: "ru", prefix: "ru", hreflang: "ru", label: "Русский", labelZh: "俄语", countries: ["RU", "BY", "KZ", "KG"] },
    { code: "sk", prefix: "sk", hreflang: "sk", label: "Slovenčina", labelZh: "斯洛伐克语", countries: ["SK"] },
    { code: "sl", prefix: "sl", hreflang: "sl", label: "Slovenščina", labelZh: "斯洛文尼亚语", countries: ["SI"] },
    { code: "sq", prefix: "sq", hreflang: "sq", label: "Shqip", labelZh: "阿尔巴尼亚语", countries: ["AL", "XK"] },
    { code: "sr", prefix: "sr", hreflang: "sr", label: "Српски", labelZh: "塞尔维亚语", countries: ["RS", "ME", "BA"] },
    { code: "sv", prefix: "sv", hreflang: "sv", label: "Svenska", labelZh: "瑞典语", countries: ["SE"] },
    { code: "th", prefix: "th", hreflang: "th", label: "ไทย", labelZh: "泰语", countries: ["TH"] },
    { code: "tr", prefix: "tr", hreflang: "tr", label: "Türkçe", labelZh: "土耳其语", countries: ["TR"] },
    { code: "uk", prefix: "uk", hreflang: "uk", label: "Українська", labelZh: "乌克兰语", countries: ["UA"] },
];
export const SITE_LOCALE_CODES = SITE_LOCALES.map((l) => l.code);
export const isSiteLocale = (x: unknown): x is SiteLocaleCode => (SITE_LOCALE_CODES as readonly string[]).includes(String(x));
export const LEGACY_DEFAULT_ENABLED: LocaleCode[] = [...LOCALE_CODES];
export const NEW_SITE_DEFAULT_ENABLED: SiteLocaleCode[] = ["zh-hans", "en"];
const BY_CODE = new Map(SITE_LOCALES.map((l) => [l.code, l]));
const BY_PREFIX = new Map(SITE_LOCALES.filter((l) => l.prefix).map((l) => [l.prefix, l]));
export function localeDef(code?: string | null): LocaleDef<SiteLocaleCode> {
    return BY_CODE.get(String(code || "").toLowerCase() as SiteLocaleCode) || BY_CODE.get(DEFAULT_LOCALE)!;
}
export function splitLocalePath(pathname: string): {
    locale: SiteLocaleCode;
    path: string;
    hadPrefix: boolean;
    redundant: boolean;
} {
    const clean = "/" + String(pathname || "/").replace(/^\/+/, "");
    const seg = clean.split("/")[1]?.toLowerCase() || "";
    const rest = clean.slice(seg.length + 1) || "/";
    if (seg === "zh" || seg === "zh-hans") {
        return { locale: DEFAULT_LOCALE, path: rest.startsWith("/") ? rest : "/" + rest, hadPrefix: true, redundant: true };
    }
    const hit = BY_PREFIX.get(seg);
    if (hit) {
        return { locale: hit.code, path: rest.startsWith("/") ? rest : "/" + rest, hadPrefix: true, redundant: false };
    }
    return { locale: DEFAULT_LOCALE, path: clean, hadPrefix: false, redundant: false };
}
export function localizePath(path: string, locale: LocaleCode | string): string {
    const def = localeDef(locale);
    const clean = "/" + String(path || "/").replace(/^\/+/, "");
    if (!def.prefix)
        return clean;
    return `/${def.prefix}${clean === "/" ? "" : clean}`;
}
export function suggestLocale(acceptLanguage?: string | null, country?: string | null): SiteLocaleCode {
    const al = String(acceptLanguage || "").toLowerCase();
    if (/zh-(tw|hk|mo|hant)/.test(al))
        return "zh-hant";
    if (al.startsWith("zh"))
        return "zh-hans";
    for (const l of SITE_LOCALES) {
        if (l.code === DEFAULT_LOCALE)
            continue;
        if (al.startsWith(l.code))
            return l.code;
    }
    const c = String(country || "").toUpperCase();
    if (c) {
        const hit = SITE_LOCALES.find((l) => l.countries.includes(c));
        if (hit)
            return hit.code;
    }
    return DEFAULT_LOCALE;
}
export function hreflangLinks(origin: string, alternates: Array<{
    locale: string;
    slug: string;
}>, pathOf: (slug: string) => string) {
    const links = alternates.map((a) => {
        const def = localeDef(a.locale);
        return { hreflang: def.hreflang, href: `${origin}${localizePath(pathOf(a.slug), def.code)}` };
    });
    const dflt = alternates.find((a) => a.locale === DEFAULT_LOCALE);
    if (dflt)
        links.push({ hreflang: "x-default", href: `${origin}${pathOf(dflt.slug)}` });
    return links;
}
export type SiteLanguagesCheck = {
    ok: true;
    value: {
        enabled: string[];
        default: string;
    };
} | {
    ok: false;
    error: string;
    seen: {
        enabled: string[];
        default: string;
    };
};
export function validateSiteLanguages(raw: unknown): SiteLanguagesCheck {
    const v: any = typeof raw === "string" ? (() => { try {
        return JSON.parse(raw);
    }
    catch {
        return null;
    } })() : raw;
    if (!v || typeof v !== "object")
        return { ok: false, error: "站点语言要写成 { enabled: [...], default: ... } 这种形状", seen: { enabled: [], default: "" } };
    const known = SITE_LOCALE_CODES as readonly string[];
    const enabled: string[] = Array.isArray(v.enabled)
        ? [...new Set((v.enabled as any[]).map((x) => String(x ?? "").trim().toLowerCase()).filter(Boolean))]
        : [];
    const seenDefault = String(v.default ?? "").trim().toLowerCase();
    if (!enabled.length)
        return { ok: false, error: "至少要开一种语言（一种都不开的话，前台不知道该给访客看什么）", seen: { enabled, default: seenDefault } };
    const bad = enabled.filter((x) => !known.includes(x));
    if (bad.length)
        return { ok: false, error: `不认识这几种语言：${bad.join("、")}（可选：${known.join(" / ")}）`, seen: { enabled, default: seenDefault } };
    const def = String(v.default ?? enabled[0]).trim().toLowerCase();
    if (!enabled.includes(def)) {
        return { ok: false, error: `默认语言「${def}」不在已开的语言里（已开：${enabled.join(" / ")}）—— 访客会被悄悄送进别的语言，而没人看得出是设置错了`, seen: { enabled, default: def } };
    }
    return { ok: true, value: { enabled, default: def } };
}
export function newSiteLanguages(languages?: string[] | null, defaultLanguage?: string | null): {
    enabled: string[];
    default: string;
} {
    const want = { enabled: Array.isArray(languages) && languages.length ? languages : NEW_SITE_DEFAULT_ENABLED, default: defaultLanguage || (Array.isArray(languages) && languages.length ? languages[0] : "zh-hans") };
    const ck = validateSiteLanguages(want);
    return ck.ok ? ck.value : { enabled: [...NEW_SITE_DEFAULT_ENABLED], default: "zh-hans" };
}
