import type { LocaleCode } from "./locales";
const INTL_BY_LOCALE: Record<LocaleCode, string> = {
    "zh-hans": "zh-CN",
    "zh-hant": "zh-TW",
    en: "en-US",
    es: "es-ES",
    vi: "vi-VN",
    ko: "ko-KR",
    ja: "ja-JP",
};
export function intlLocale(lang: unknown): string {
    const k = String(lang || "") as LocaleCode;
    return INTL_BY_LOCALE[k] || "en-US";
}
export function isoDate(d: Date): string {
    return d.toLocaleDateString("en-CA");
}
