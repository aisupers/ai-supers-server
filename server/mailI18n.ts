import { LOCALE_CODES, type LocaleCode } from "../shared/locales";
import { toZhHant } from "../shared/zhHant";
export type MailLang = LocaleCode;
export type Six = {
    zh: string;
    en: string;
    es: string;
    vi: string;
    ko: string;
    ja: string;
};
export function mailLang(x: unknown, fallback: MailLang = "en"): MailLang {
    const l = String(x || "").trim().toLowerCase();
    if ((LOCALE_CODES as string[]).includes(l))
        return l as MailLang;
    if (l === "zh" || l === "zh-cn" || l === "zh_cn")
        return "zh-hans";
    if (l === "zh-tw" || l === "zh-hk" || l === "zh-mo")
        return "zh-hant";
    const base = l.split(/[-_]/)[0];
    if ((LOCALE_CODES as string[]).includes(base))
        return base as MailLang;
    return fallback;
}
export function L(lang: MailLang | string, t: Six): string {
    const l = mailLang(lang);
    if (l === "zh-hans")
        return t.zh;
    if (l === "zh-hant")
        return toZhHant(t.zh);
    return t[l];
}
export function Lf(lang: MailLang | string, t: Six, vars: Record<string, string | number | null | undefined>): string {
    return L(lang, t).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k] ?? "") : m));
}
export const isZhLang = (l: string): boolean => String(l || "").startsWith("zh");
export function htmlLang(l: MailLang | string): string {
    const x = mailLang(l);
    return x === "zh-hans" ? "zh-Hans" : x === "zh-hant" ? "zh-Hant" : x;
}
export async function customerMailLang(email: string | null | undefined): Promise<MailLang> {
    const { localeFor, siteDefaultLocale } = await import("./emailLocale");
    const siteDef = await siteDefaultLocale().catch(() => "zh-hans" as LocaleCode);
    const addr = String(email || "").match(/[^<>\s]+@[^<>\s]+/)?.[0]?.toLowerCase() || "";
    if (!addr)
        return siteDef;
    try {
        const { getDb } = await import("./db");
        const db = getDb();
        if (!db)
            return siteDef;
        const { users } = await import("../drizzle/schema");
        const { sql } = await import("drizzle-orm");
        const [u] = await db.select({ language: users.language, country: users.country }).from(users).where(sql `lower(${users.email}) = ${addr}`).limit(1);
        return localeFor(u?.language, u?.country, siteDef);
    }
    catch {
        return siteDef;
    }
}
const ownerLangCache = new Map<string, {
    v: MailLang;
    at: number;
}>();
export async function ownerMailLang(email?: string | null): Promise<MailLang> {
    let ck = "";
    try {
        const { getCurrentTenantId } = await import("./db");
        ck = `${getCurrentTenantId() || "__single__"}|${String(email || "").toLowerCase()}`;
    }
    catch {
        ck = "";
    }
    const hit = ck ? ownerLangCache.get(ck) : undefined;
    if (hit && Date.now() - hit.at < 60000)
        return hit.v;
    const v = await ownerMailLangUncached(email);
    if (ck) {
        if (ownerLangCache.size > 2000)
            ownerLangCache.clear();
        ownerLangCache.set(ck, { v, at: Date.now() });
    }
    return v;
}
export async function ownerAgentLang(): Promise<MailLang> {
    return ownerMailLang();
}
async function ownerMailLangUncached(email?: string | null): Promise<MailLang> {
    const { siteDefaultLocale } = await import("./emailLocale");
    const zhDef = await (await import("./ownerZhDefault")).ownerZhDefault().catch(() => false);
    const siteDef = zhDef ? ("zh-hans" as LocaleCode) : await siteDefaultLocale().catch(() => "zh-hans" as LocaleCode);
    try {
        const { siteOwnerEmail } = await import("./ownerNotify");
        const mail = String(email || (await siteOwnerEmail()) || "").trim().toLowerCase();
        const { getDb } = await import("./db");
        const db: any = getDb();
        if (db && mail) {
            const { users } = await import("../drizzle/schema");
            const { sql } = await import("drizzle-orm");
            const [u]: any = await db.select({ language: users.language, manual: users.languageManual }).from(users).where(sql `lower(${users.email}) = ${mail}`).limit(1);
            if (u?.language && Number(u.manual) === 1)
                return mailLang(u.language, siteDef);
        }
    }
    catch { }
    return siteDef;
}
