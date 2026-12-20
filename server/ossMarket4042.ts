import * as P from "./boardPlugins";
type Row = {
    id: string;
    pub_version: string;
    category: string | null;
    installs: number;
};
const j = (s: unknown, d: any) => { try {
    return JSON.parse(String(s ?? "")) ?? d;
}
catch {
    return d;
} };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function verOf(home: D1Database, share: string, version: string): Promise<any | null> {
    return await home.prepare("SELECT manifest_json, files_json, r2_prefix FROM board_plugin_share_vers WHERE share_id = ? AND version = ?").bind(share, version).first().catch(() => null);
}
async function listed(home: D1Database, share: string): Promise<Row | null> {
    return (await home.prepare("SELECT id, pub_version, category, installs FROM board_plugin_shares WHERE id = ? AND pub_status = 'listed' AND pub_version IS NOT NULL AND removed_at IS NULL").bind(share).first().catch(() => null)) as Row | null;
}
async function filesWithHash(home: D1Database, r2: R2Bucket, share: string, version: string, v: any): Promise<Array<{
    p: string;
    s: number;
    h: string;
}> | null> {
    const fs: Array<{
        p: string;
        s: number;
        h?: string;
    }> = j(v.files_json, []);
    let changed = false;
    for (const f of fs) {
        if (f.h)
            continue;
        const o = await r2.get(String(v.r2_prefix) + f.p);
        if (!o)
            return null;
        f.h = hex(await crypto.subtle.digest("SHA-256", await o.arrayBuffer()));
        changed = true;
    }
    if (changed)
        await home.prepare("UPDATE board_plugin_share_vers SET files_json = ? WHERE share_id = ? AND version = ?").bind(JSON.stringify(fs), share, version).run().catch(() => { });
    return fs as Array<{
        p: string;
        s: number;
        h: string;
    }>;
}
export async function ossMarketList(home: D1Database, r2: R2Bucket): Promise<{
    items: any[];
}> {
    const rs = ((await home.prepare("SELECT id, pub_version, category, installs FROM board_plugin_shares WHERE pub_status = 'listed' AND pub_version IS NOT NULL AND removed_at IS NULL ORDER BY listed_at DESC LIMIT 200").all()) as any).results || [];
    const items = [];
    for (const r of rs as Row[]) {
        const v = await verOf(home, r.id, r.pub_version);
        if (!v)
            continue;
        const m = j(v.manifest_json, {});
        const files = await filesWithHash(home, r2, r.id, r.pub_version, v);
        if (!files)
            continue;
        items.push({
            share: r.id, version: r.pub_version, category: P.pluginCategoryOf({ category: r.category ?? m.category }), installs: Number(r.installs || 0),
            manifest: { id: m.id, version: m.version, name: m.name, summary: m.summary, description: m.description, languages: m.languages, permissions: m.permissions || [], actions: m.actions || [], category: P.pluginCategoryOf(m), price: "free" },
            files,
        });
    }
    return { items };
}
export async function ossMarketStatus(home: D1Database, shares: string[]): Promise<Record<string, {
    listed: boolean;
    version: string | null;
}>> {
    const out: Record<string, {
        listed: boolean;
        version: string | null;
    }> = {};
    for (const s of shares.slice(0, 100)) {
        if (!/^[A-Za-z0-9_-]{4,64}$/.test(s))
            continue;
        const r = await listed(home, s);
        out[s] = { listed: !!r, version: r?.pub_version ?? null };
    }
    return out;
}
export async function ossMarketFile(home: D1Database, r2: R2Bucket, share: string, version: string, path: string): Promise<{
    bytes: ArrayBuffer;
    type: string;
} | null> {
    const r = await listed(home, share);
    if (!r || r.pub_version !== version)
        return null;
    const p = P.pluginFilePath(path);
    if (!p)
        return null;
    const v = await verOf(home, share, version);
    if (!v || !(j(v.files_json, []) as Array<{
        p: string;
    }>).some((f) => f.p === p))
        return null;
    const o = await r2.get(String(v.r2_prefix) + p);
    if (!o)
        return null;
    return { bytes: await o.arrayBuffer(), type: P.pluginFileType(p) };
}
