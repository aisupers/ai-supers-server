import { getCurrentTenantId } from "./db";
import { getPlatformControlDb, getRawWorkerEnv } from "./platformContext";
export type Brand = {
    id: string;
    name: string;
    shortName: string;
    logoUrl: string | null;
    primaryColor: string | null;
    rootDomain: string | null;
    mailFromDomain: string | null;
    mailFromName: string;
    supportEmail: string | null;
    siteBadge: "brand" | "off";
    features: Record<string, boolean>;
    isPlatform: boolean;
};
export const DLXAI_BRAND: Brand = Object.freeze({
    id: "dlxai", name: "DlxAi.Ai", shortName: "DlxAi", logoUrl: null, primaryColor: null, rootDomain: "dlxai.ai",
    mailFromDomain: null, mailFromName: "DlxAi.Ai", supportEmail: null, siteBadge: "brand", features: {}, isPlatform: true,
}) as Brand;
const TTL = 60000;
const brandCache = new Map<string, {
    v: Brand;
    exp: number;
}>();
const tenantBrandCache = new Map<string, {
    v: string | null;
    exp: number;
}>();
function toBrand(r: any): Brand {
    let features: Record<string, boolean> = {};
    try {
        const f = JSON.parse(String(r.features_json || "{}"));
        if (f && typeof f === "object" && !Array.isArray(f))
            features = f;
    }
    catch { }
    const id = String(r.id);
    return {
        id, name: String(r.name), shortName: String(r.short_name || r.name), logoUrl: r.logo_url ? String(r.logo_url) : null,
        primaryColor: /^#[0-9a-fA-F]{6}$/.test(String(r.primary_color || "")) ? String(r.primary_color) : null,
        rootDomain: r.root_domain ? String(r.root_domain) : null, mailFromDomain: r.mail_from_domain ? String(r.mail_from_domain) : null,
        mailFromName: String(r.mail_from_name || r.name), supportEmail: r.support_email ? String(r.support_email) : null,
        siteBadge: r.site_badge === "off" ? "off" : "brand", features, isPlatform: id === "dlxai",
    };
}
export async function brandById(controlDb: D1Database | null | undefined, id: string | null | undefined): Promise<Brand> {
    const key = String(id || "").trim();
    if (!key || key === "dlxai" || !controlDb)
        return DLXAI_BRAND;
    const hit = brandCache.get(key);
    if (hit && hit.exp > Date.now())
        return hit.v;
    let v = DLXAI_BRAND;
    try {
        const r: any = await controlDb.prepare("SELECT * FROM brands WHERE id = ? AND status = 'active'").bind(key).first();
        if (r)
            v = toBrand(r);
    }
    catch { }
    brandCache.set(key, { v, exp: Date.now() + TTL });
    return v;
}
export async function brandIdOfTenant(controlDb: D1Database | null | undefined, tenantId: string | null | undefined): Promise<string | null> {
    const tid = String(tenantId || "");
    if (!tid || tid === "platform" || !controlDb)
        return null;
    const hit = tenantBrandCache.get(tid);
    if (hit && hit.exp > Date.now())
        return hit.v;
    let v: string | null = null;
    try {
        const r: any = await controlDb.prepare("SELECT brand_id FROM tenants WHERE id = ?").bind(tid).first();
        v = r?.brand_id ? String(r.brand_id) : null;
    }
    catch { }
    tenantBrandCache.set(tid, { v, exp: Date.now() + TTL });
    return v;
}
export async function currentBrand(): Promise<Brand> {
    const control = (getPlatformControlDb() || getRawWorkerEnv()?.CONTROL_DB) as D1Database | undefined;
    return brandById(control, await brandIdOfTenant(control, getCurrentTenantId()));
}
export function brandFeature(b: Brand, key: string, dflt: boolean): boolean {
    return typeof b.features[key] === "boolean" ? b.features[key] : dflt;
}
export function _resetBrandCache(): void { brandCache.clear(); tenantBrandCache.clear(); }
