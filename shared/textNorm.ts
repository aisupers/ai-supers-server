export const INVISIBLE_RE = /[\p{Cf}​-‏⁠-⁯﻿­᠎͏ᅟᅠㅤﾠ]/gu;
export function normText(v: unknown): string {
    return String(v ?? "").normalize("NFKC").replace(INVISIBLE_RE, "");
}
const CONFUSABLE: Record<string, string> = {
    "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O", "Ρ": "P", "Τ": "T", "Υ": "Y", "Χ": "X",
    "α": "a", "ι": "i", "κ": "k", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "χ": "x", "γ": "y", "ϲ": "c", "ϳ": "j",
    "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T", "Х": "X", "У": "Y", "Ѕ": "S", "І": "I", "Ј": "J", "Ԁ": "D", "Ү": "Y", "Ӏ": "I",
    "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "у": "y", "х": "x", "ѕ": "s", "і": "i", "ј": "j", "ԁ": "d", "һ": "h", "ӏ": "l", "ԛ": "q", "ԝ": "w", "ү": "y",
    "ı": "i", "ȷ": "j", "ɡ": "g", "ł": "l", "ø": "o", "Ø": "O", "đ": "d", "Đ": "D",
};
const CONFUSABLE_RE = new RegExp(`[${Object.keys(CONFUSABLE).join("")}]`, "gu");
export function skeleton(v: unknown): string {
    return normText(v).normalize("NFD").replace(/\p{M}/gu, "").replace(CONFUSABLE_RE, (ch) => CONFUSABLE[ch] || ch).normalize("NFC");
}
