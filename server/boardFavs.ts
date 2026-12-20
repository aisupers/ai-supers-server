const CLEAN = /[\u0000-\u001f<>]/g;
export function favCatName(v: unknown): string { return String(v ?? "").replace(CLEAN, "").trim().slice(0, 20); }
export function favTitle(v: unknown): string { return String(v ?? "").replace(/\s+/g, " ").replace(CLEAN, "").trim().slice(0, 60); }
export function favTags(v: unknown): string[] {
    const raw = Array.isArray(v) ? v.map(String) : String(v ?? "").split(/[,，、\s]+/);
    const out: string[] = [];
    for (const t of raw) {
        const x = t.replace(CLEAN, "").replace(/^#+/, "").trim().slice(0, 12);
        if (x && !out.includes(x))
            out.push(x);
        if (out.length >= 8)
            break;
    }
    return out;
}
export function favTagsOf(v: unknown): string[] {
    if (!v)
        return [];
    try {
        const a = JSON.parse(String(v));
        return Array.isArray(a) ? favTags(a) : [];
    }
    catch {
        return [];
    }
}
export const FAV_CATS_MAX = 50;
