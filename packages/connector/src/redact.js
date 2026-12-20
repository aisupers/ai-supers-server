export const mask = (s) => (s.length <= 6 ? "****" : `${s.slice(0, 2)}****${s.slice(-2)}`);
const RULES = [
    /\bdev_[A-Za-z0-9_]{32,}/g,
    /\bagk_[A-Za-z0-9_-]{20,}/g,
    /\bsk-[A-Za-z0-9_-]{20,}/g,
    /\b(?:ghp|gho|github_pat|xox[abp]|AKIA)[A-Za-z0-9_-]{16,}/g,
    /(?<=\bBearer\s+)[A-Za-z0-9._~+/=-]{10,}/g,
    /(?<=\b(?:password|passwd|pwd|passcode|token|secret|api[_-]?key|access[_-]?key|authorization)["']?\s*[=:]\s*["']?)(?!(?:Bearer|Basic|Device)\b)[^\s"',;&]{4,}/gi,
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    /(?<![\w+])\+\d(?:[ -]?\d){7,14}(?!\d)/g,
    /(?<![\w.])1[3-9]\d{9}(?![\w.])/g,
];
export function redact(text) {
    let s = String(text ?? "");
    for (const re of RULES)
        s = s.replace(re, mask);
    return s;
}
export function redactDeep(v, depth = 0) {
    if (depth > 20)
        return null;
    if (typeof v === "string")
        return redact(v);
    if (Array.isArray(v))
        return v.map((x) => redactDeep(x, depth + 1));
    if (v && typeof v === "object")
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactDeep(x, depth + 1)]));
    return v;
}
