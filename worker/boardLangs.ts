export type BoardLangRegion = "zh" | "asia" | "europe" | "americas";
export const BOARD_LANG_LIST = [
    ["zh", "简体中文", "zh", "zh-CN", "简体中文", "Chinese (Simplified)"],
    ["zh-hant", "繁體中文", "zh", "zh-Hant", "繁体中文", "Chinese (Traditional)"],
    ["en", "English", "americas", "en", "英语", "English"],
    ["es", "Español", "americas", "es", "西班牙语", "Spanish"],
    ["pt", "Português", "americas", "pt", "葡萄牙语", "Portuguese"],
    ["fr", "Français", "europe", "fr", "法语", "French"],
    ["de", "Deutsch", "europe", "de", "德语", "German"],
    ["it", "Italiano", "europe", "it", "意大利语", "Italian"],
    ["nl", "Nederlands", "europe", "nl", "荷兰语", "Dutch"],
    ["pl", "Polski", "europe", "pl", "波兰语", "Polish"],
    ["cs", "Čeština", "europe", "cs", "捷克语", "Czech"],
    ["sk", "Slovenčina", "europe", "sk", "斯洛伐克语", "Slovak"],
    ["sl", "Slovenščina", "europe", "sl", "斯洛文尼亚语", "Slovenian"],
    ["hu", "Magyar", "europe", "hu", "匈牙利语", "Hungarian"],
    ["ro", "Română", "europe", "ro", "罗马尼亚语", "Romanian"],
    ["sr", "Srpski", "europe", "sr-Latn", "塞尔维亚语", "Serbian"],
    ["sq", "Shqip", "europe", "sq", "阿尔巴尼亚语", "Albanian"],
    ["el", "Ελληνικά", "europe", "el", "希腊语", "Greek"],
    ["ru", "Русский", "europe", "ru", "俄语", "Russian"],
    ["uk", "Українська", "europe", "uk", "乌克兰语", "Ukrainian"],
    ["sv", "Svenska", "europe", "sv", "瑞典语", "Swedish"],
    ["da", "Dansk", "europe", "da", "丹麦语", "Danish"],
    ["nb", "Norsk", "europe", "nb", "挪威语", "Norwegian"],
    ["tr", "Türkçe", "europe", "tr", "土耳其语", "Turkish"],
    ["ja", "日本語", "asia", "ja", "日语", "Japanese"],
    ["ko", "한국어", "asia", "ko", "韩语", "Korean"],
    ["vi", "Tiếng Việt", "asia", "vi", "越南语", "Vietnamese"],
    ["th", "ไทย", "asia", "th", "泰语", "Thai"],
    ["id", "Bahasa Indonesia", "asia", "id", "印尼语", "Indonesian"],
    ["hi", "हिन्दी", "asia", "hi", "印地语", "Hindi"],
] as const;
export type BoardLang = (typeof BOARD_LANG_LIST)[number][0];
export const BOARD_LANG_CODES: BoardLang[] = BOARD_LANG_LIST.map((x) => x[0]);
export const OLD_LANGS = ["zh", "zh-hant", "en", "es", "vi", "ja", "ko"] as const;
export const NEW_LANGS = BOARD_LANG_CODES.filter((c) => !(OLD_LANGS as readonly string[]).includes(c)) as Exclude<BoardLang, (typeof OLD_LANGS)[number]>[];
export type NewLang = (typeof NEW_LANGS)[number];
export const BOARD_LANG_SHOWN = ["zh", "zh-hant", "en", "es", "vi", "ja", "ko", "pt", "fr", "de", "it", "uk"] as const;
export function wsLangByCountry(cc: unknown): string {
    const c = String(cc || "").toUpperCase();
    return c === "TW" || c === "HK" || c === "MO" ? "zh-hant" : c === "CN" || c === "SG" ? "zh" : "en";
}
export function pickBoardLang(t: string): string {
    var r = pickBoardLangAll(t), shown = ["zh", "zh-hant", "en", "es", "vi", "ja", "ko", "pt", "fr", "de", "it", "uk"];
    return !r ? "" : shown.indexOf(r) >= 0 ? r : "en";
}
export function pickBoardLangAll(t: string): string {
    t = String(t || "").trim().toLowerCase().replace(/_/g, "-");
    if (!t)
        return "";
    if (/^zh-(tw|hk|mo|hant)/.test(t))
        return "zh-hant";
    if (t.indexOf("zh") === 0)
        return "zh";
    var base = t.split("-")[0];
    if (base === "no" || base === "nn")
        return "nb";
    if (base === "in")
        return "id";
    if (base === "sh" || base === "bs" || base === "hr")
        return "sr";
    var all = ["en", "es", "pt", "fr", "de", "it", "nl", "pl", "cs", "sk", "sl", "hu", "ro", "sr", "sq", "el", "ru", "uk", "sv", "da", "nb", "tr", "ja", "ko", "vi", "th", "id", "hi"];
    return all.indexOf(base) >= 0 ? base : "";
}
export function boardLangListJson(): string {
    return JSON.stringify(BOARD_LANG_LIST.filter((x) => (BOARD_LANG_SHOWN as readonly string[]).includes(x[0]))).replace(/</g, "\\u003c");
}
