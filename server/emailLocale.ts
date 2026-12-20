import { LOCALE_CODES, type LocaleCode } from "../shared/locales";
import { intlLocale } from "../shared/dateLocale";
const BY_COUNTRY: Record<string, LocaleCode> = {
    CN: "zh-hans", SG: "zh-hans", MY: "zh-hans", TW: "zh-hant", HK: "zh-hant", MO: "zh-hant",
    JP: "ja", KR: "ko", VN: "vi",
    ES: "es", MX: "es", AR: "es", CO: "es", CL: "es", PE: "es", VE: "es", EC: "es", GT: "es", CU: "es", BO: "es", DO: "es", HN: "es", PY: "es", SV: "es", NI: "es", CR: "es", PA: "es", UY: "es",
};
export function localeFor(language?: string | null, country?: string | null, fallback: LocaleCode = "zh-hans"): LocaleCode {
    const l = String(language || "").toLowerCase();
    if ((LOCALE_CODES as string[]).includes(l))
        return l as LocaleCode;
    if (l === "zh" || l === "zh-cn")
        return "zh-hans";
    if (l === "zh-tw" || l === "zh-hk")
        return "zh-hant";
    if (l.startsWith("en"))
        return "en";
    const c = String(country || "").toUpperCase();
    return BY_COUNTRY[c] || (c ? "en" : fallback);
}
export function parseSiteDefaultLocale(raw: unknown): LocaleCode {
    try {
        const v: any = typeof raw === "string" ? JSON.parse(raw || "null") : raw;
        const d = String(v?.default || "").trim().toLowerCase();
        if ((LOCALE_CODES as string[]).includes(d))
            return d as LocaleCode;
        const first = Array.isArray(v?.enabled) ? String(v.enabled[0] || "").toLowerCase() : "";
        if ((LOCALE_CODES as string[]).includes(first))
            return first as LocaleCode;
    }
    catch { }
    return "zh-hans";
}
const siteLocaleCache = new Map<string, {
    v: LocaleCode;
    at: number;
}>();
const SITE_LOCALE_TTL = 30000;
export async function siteDefaultLocale(): Promise<LocaleCode> {
    let key = "__single__";
    try {
        const { getCurrentTenantId, getSetting } = await import("./db");
        key = getCurrentTenantId() || "__single__";
        const hit = siteLocaleCache.get(key);
        if (hit && Date.now() - hit.at < SITE_LOCALE_TTL)
            return hit.v;
        const v = parseSiteDefaultLocale(await getSetting("site_languages"));
        siteLocaleCache.set(key, { v, at: Date.now() });
        return v;
    }
    catch {
        return siteLocaleCache.get(key)?.v || "zh-hans";
    }
}
export function clearSiteLocaleCache(): void { siteLocaleCache.clear(); }
export function ownerLocaleFrom(ownerLanguage: string | null | undefined, siteDefault: LocaleCode): "zh" | "en" {
    const l = String(ownerLanguage || "").trim().toLowerCase();
    if (l)
        return l.startsWith("zh") ? "zh" : "en";
    return siteDefault.startsWith("zh") ? "zh" : "en";
}
export function footerLocale(l: LocaleCode): "zh" | "en" { return l.startsWith("zh") ? "zh" : "en"; }
export function fmtWhen(d: Date, l: LocaleCode, timeZone?: string | null): string {
    const tz = timeZone && isValidTz(timeZone) ? timeZone : "UTC";
    const s = d.toLocaleString(intlLocale(l), { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    let zoneName = tz;
    try {
        zoneName = new Intl.DateTimeFormat(intlLocale(l), { timeZone: tz, timeZoneName: "long" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value || tz;
    }
    catch { }
    return `${s}（${zoneName}）`.replace("（", l.startsWith("zh") || l === "ja" ? "（" : " (").replace("）", l.startsWith("zh") || l === "ja" ? "）" : ")");
}
export function fmtOwnerWhen(d: Date, l: LocaleCode, timeZone: string): string {
    const tz = isValidTz(timeZone) ? timeZone : "UTC";
    const s = d.toLocaleString(intlLocale(l), { timeZone: tz, month: l.startsWith("zh") || l === "ja" || l === "ko" ? "long" : "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    let zoneName = tz;
    try {
        zoneName = new Intl.DateTimeFormat(intlLocale(l), { timeZone: tz, timeZoneName: "long" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value || tz;
    }
    catch { }
    return l.startsWith("zh") || l === "ja" ? `${s}（${zoneName}）` : `${s} (${zoneName})`;
}
function isValidTz(tz: string): boolean { try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
}
catch {
    return false;
} }
