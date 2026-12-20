import { isOssBuild } from "../shared/ossBuild";
export type OurProduct = {
    id: string;
    name: string;
    url: string;
    icon: string;
};
export const OUR_PRODUCTS_DEFAULT = [{ id: "dlxai", name: "DlxAi 建站", url: "https://dlxai.ai/admin", icon: "globe" }];
const ICONS = new Set(["globe", "receipt", "building-2", "package", "credit-card", "shopping-bag", "book-open", "app-window", "external-link", "notebook-pen", "calendar"]);
export function cleanProducts(v: unknown): Array<OurProduct & {
    members: number[] | null;
}> {
    const list = Array.isArray(v) ? v : [];
    const out: Array<OurProduct & {
        members: number[] | null;
    }> = [];
    for (const x of list.slice(0, 30)) {
        if (!x || typeof x !== "object")
            continue;
        const id = String((x as any).id || ""), name = String((x as any).name || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 24);
        let url = "";
        try {
            const u = new URL(String((x as any).url || ""));
            if (u.protocol === "https:" && !u.username && !u.password)
                url = u.toString();
        }
        catch { }
        if (!/^[a-z0-9-]{2,32}$/.test(id) || !name || !url || out.some((o) => o.id === id))
            continue;
        const icon = ICONS.has(String((x as any).icon)) ? String((x as any).icon) : "external-link";
        const m = (x as any).members;
        out.push({ id, name, url, icon, members: Array.isArray(m) ? m.map(Number).filter((n) => Number.isInteger(n) && n > 0) : null });
    }
    return out;
}
export async function productsFor(home: D1Database, ws: number, memberId: number): Promise<OurProduct[]> {
    const r: any = await home.prepare("SELECT v FROM board_config WHERE k = 'our_products'").first().catch(() => null);
    const def: unknown = [];
    let raw: unknown = def;
    if (r?.v) {
        try {
            raw = JSON.parse(String(r.v));
        }
        catch {
            raw = def;
        }
    }
    return cleanProducts(raw).filter((p) => !p.members || (ws === 0 && p.members.includes(memberId))).map(({ members, ...p }) => p);
}
