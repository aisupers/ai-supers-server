import { getSetting } from "./db";
import { createTenantCache } from "./tenantScope";
export type BrandConfig = {
    brandName: string;
    brandShort: string;
    brandDomain: string;
    siteUrl: string;
    supportEmail: string;
    supportEmailSet: boolean;
    ownerEmail: string;
    adminEmail: string;
    logoUrl: string | null;
    primaryColor: string;
    emailMark: {
        iconUrl: string;
        title: string;
    } | null;
};
const DEFAULTS: BrandConfig = {
    brandName: "My Platform",
    brandShort: "MP",
    brandDomain: "example.com",
    siteUrl: "https://example.com",
    supportEmail: "support@example.com",
    supportEmailSet: false,
    ownerEmail: "admin@example.com",
    adminEmail: "admin@example.com",
    logoUrl: null,
    primaryColor: "#F59E0B",
    emailMark: null,
};
const CACHE_TTL_MS = 60 * 1000;
const brandCache = createTenantCache<BrandConfig>(CACHE_TTL_MS, async () => {
    const [name, short, domain, support, owner, admin, emailLogo, logo, color, theme] = await Promise.all([
        getSetting("brand_name"),
        getSetting("brand_short"),
        getSetting("brand_domain"),
        getSetting("brand_support_email"),
        getSetting("owner_email"),
        getSetting("primary_admin_email"),
        getSetting("brand_email_logo"),
        getSetting("brand_logo"),
        getSetting("brand_primary_color"),
        getSetting("site_theme"),
    ]);
    let themeColor = "";
    try {
        const { THEME_STYLES } = await import("../shared/siteStyles");
        themeColor = THEME_STYLES.find((t) => t.key === theme)?.swatch?.[1] || "";
    }
    catch { }
    let primaryHost = "";
    try {
        const { getCurrentTenantId } = await import("./db");
        const tid = getCurrentTenantId();
        if (tid && tid !== "platform") {
            const { getPlatformControlDb } = await import("./platformContext");
            const r: any = await getPlatformControlDb()?.prepare("SELECT hostname FROM tenant_domains WHERE tenant_id = ? AND released_at IS NULL ORDER BY is_primary DESC LIMIT 1").bind(tid).first();
            primaryHost = String(r?.hostname || "");
        }
    }
    catch { }
    const brandDomain = (primaryHost || domain || DEFAULTS.brandDomain).replace(/^https?:\/\//, "").replace(/\/$/, "");
    const value: BrandConfig = {
        brandName: name || DEFAULTS.brandName,
        brandShort: short || name || DEFAULTS.brandShort,
        brandDomain,
        siteUrl: `https://${brandDomain}`,
        supportEmail: support || `support@${brandDomain}`,
        supportEmailSet: !!support,
        ownerEmail: owner || admin || DEFAULTS.ownerEmail,
        adminEmail: admin || owner || DEFAULTS.adminEmail,
        logoUrl: normalizeEmailLogo(emailLogo || logo, `https://${brandDomain}`),
        primaryColor: /^#[0-9a-fA-F]{6}$/.test(color || "") ? (color as string) : /^#[0-9a-fA-F]{6}$/.test(themeColor) ? themeColor : DEFAULTS.primaryColor,
        emailMark: await (async () => {
            try {
                if ((await import("./db")).getCurrentTenantId() !== "platform")
                    return null;
                return (await import("./emailBrandHeader")).PLATFORM_EMAIL_MARK;
            }
            catch {
                return null;
            }
        })(),
    };
    return value;
});
function normalizeEmailLogo(raw: string | null | undefined, siteUrl: string): string | null {
    const v = (raw || "").trim();
    if (!v)
        return null;
    const abs = /^https?:\/\//i.test(v) ? v : `${siteUrl}/${v.replace(/^\//, "")}`;
    if (/\.svg(\?|$)/i.test(abs))
        return null;
    return abs;
}
export async function getBrandConfig(): Promise<BrandConfig> {
    return brandCache.get();
}
const LOCALE_ALIAS: Record<string, string> = {
    zh: "zh-hans", "zh-cn": "zh-hans", "zh-hans": "zh-hans",
    "zh-tw": "zh-hant", "zh-hk": "zh-hant", "zh-hant": "zh-hant",
};
const brandNameByLocale = createTenantCache<Record<string, string>>(CACHE_TTL_MS, async () => {
    const out: Record<string, string> = {};
    try {
        const { getDb } = await import("./db");
        const d = getDb();
        if (!d)
            return out;
        const { translationOverrides } = await import("../drizzle/schema");
        const { eq } = await import("drizzle-orm");
        const rows: any[] = await d.select().from(translationOverrides).where(eq(translationOverrides.key, "site.brandName"));
        for (const r of rows) {
            const v = String(r?.value || "").trim();
            if (v)
                out[String(r.locale || "").toLowerCase()] = v;
        }
    }
    catch { }
    return out;
});
export async function brandNameForLocale(locale: string | null | undefined): Promise<string> {
    const brand = await getBrandConfig();
    const lc = String(locale || "").toLowerCase();
    if (!lc)
        return brand.brandName;
    const key = LOCALE_ALIAS[lc] || lc;
    try {
        const map = await brandNameByLocale.get();
        return map[key] || map[lc] || brand.brandName;
    }
    catch {
        return brand.brandName;
    }
}
export function clearBrandConfigCache() {
    brandCache.clear();
    brandNameByLocale.clear();
    superAdminCache.clear();
}
const superAdminCache = createTenantCache<string[]>(CACHE_TTL_MS, async () => {
    let list: string[] = [];
    try {
        const raw = await getSetting("super_admin_emails");
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                list = parsed.filter((e): e is string => typeof e === "string" && e.includes("@")).map((e) => e.trim().toLowerCase());
            }
        }
    }
    catch {
    }
    if (list.length === 0) {
        const brand = await getBrandConfig();
        list = Array.from(new Set([brand.adminEmail, brand.ownerEmail].filter(Boolean).map((e) => e.toLowerCase())));
    }
    return list;
});
export async function getSuperAdminEmails(): Promise<string[]> {
    return superAdminCache.get();
}
export async function customerReplyTo(): Promise<string> {
    try {
        const { getSetting } = await import("./db");
        const r = String((await getSetting("email_reply_to")) || "").trim();
        if (r)
            return r;
    }
    catch { }
    const b = await getBrandConfig();
    return b.supportEmailSet ? b.supportEmail : "";
}
