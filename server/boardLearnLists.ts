import { learnFileOk } from "./boardLearn";
export type LearnList = {
    id: string;
    name: string;
    items: string[];
};
export const LEARN_LISTS_MAX = 50;
export const LEARN_LIST_ITEMS_MAX = 500;
export const LEARN_LISTS_BYTES_MAX = 100000;
export const LEARN_LISTS_DDL = "CREATE TABLE IF NOT EXISTS board_learn_lists (member_id INTEGER PRIMARY KEY, lists TEXT NOT NULL DEFAULT '[]', rev INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)";
export function learnListName(v: unknown): string | null {
    const s = String(v ?? "").trim();
    if (!s || s.length > 40 || /[\u0000-\u001f\u007f<>]/.test(s))
        return null;
    return s;
}
export function learnListsClean(raw: unknown): LearnList[] {
    const out: LearnList[] = [];
    const ids = new Set<string>();
    for (const l of Array.isArray(raw) ? raw : []) {
        if (out.length >= LEARN_LISTS_MAX)
            break;
        const id = String((l as any)?.id ?? "");
        const name = learnListName((l as any)?.name);
        if (!/^[a-z0-9]{6,24}$/.test(id) || ids.has(id) || !name)
            continue;
        const seen = new Set<string>();
        const items: string[] = [];
        for (const f of Array.isArray((l as any)?.items) ? (l as any).items : []) {
            if (items.length >= LEARN_LIST_ITEMS_MAX)
                break;
            if (typeof f !== "string" || !learnFileOk(f) || seen.has(f))
                continue;
            seen.add(f);
            items.push(f);
        }
        ids.add(id);
        out.push({ id, name, items });
    }
    return out;
}
