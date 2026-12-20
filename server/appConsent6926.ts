import { acctNormOrigin } from "./acctCenter6926";
export const MKT_OPT_OUT_COUNTRIES = new Set(["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH"]);
export function mktDefaultFor(country: unknown): boolean {
    return !MKT_OPT_OUT_COUNTRIES.has(String(country || "").toUpperCase());
}
export function consentSrc(v: unknown, ownHosts: string[] = []): string {
    if (v === "official" || v == null || v === "")
        return "official";
    return acctNormOrigin(v, ownHosts) || "official";
}
const SCHEMA = "CREATE TABLE IF NOT EXISTS acct_consent_pending (email TEXT PRIMARY KEY, on_flag INTEGER NOT NULL, src TEXT NOT NULL, country TEXT, at INTEGER NOT NULL)";
const done = new WeakSet<object>();
async function schema(db: D1Database) { if (done.has(db))
    return; await db.prepare(SCHEMA).run(); done.add(db); }
export const CONSENT_PENDING_MS = 24 * 3600000;
export async function consentPendingPut(db: D1Database, p: {
    email: string;
    on: boolean;
    src: string;
    country: string;
}, now = Date.now()): Promise<void> {
    const email = String(p.email || "").trim().toLowerCase();
    if (!email.includes("@") || email.length > 200)
        return;
    await schema(db);
    await db.prepare("DELETE FROM acct_consent_pending WHERE at < ?").bind(now - CONSENT_PENDING_MS).run();
    await db.prepare("INSERT INTO acct_consent_pending (email, on_flag, src, country, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET on_flag = excluded.on_flag, src = excluded.src, country = excluded.country, at = excluded.at")
        .bind(email, p.on ? 1 : 0, p.src, String(p.country || "").slice(0, 2), now).run();
}
export async function consentPendingTake(db: D1Database, emailIn: string, now = Date.now()): Promise<{
    email: string;
    on: boolean;
    src: string;
    country: string;
} | null> {
    const email = String(emailIn || "").trim().toLowerCase();
    if (!email)
        return null;
    await schema(db);
    const r: any = await db.prepare("SELECT on_flag, src, country, at FROM acct_consent_pending WHERE email = ?").bind(email).first();
    if (!r)
        return null;
    await db.prepare("DELETE FROM acct_consent_pending WHERE email = ?").bind(email).run();
    if (Number(r.at) < now - CONSENT_PENDING_MS)
        return null;
    return { email, on: Number(r.on_flag) === 1, src: String(r.src || "official"), country: String(r.country || "") };
}
export async function recordAppConsent(p: {
    email: string;
    on: boolean;
    src: string;
    country: string;
    ip?: string;
}, now = Date.now()): Promise<boolean> {
    const { getDb } = await import("./db");
    const db = getDb();
    if (!db)
        return false;
    const { emailPreferences, consentLogs } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    const email = p.email.toLowerCase();
    const [pref]: any = await db.select().from(emailPreferences).where(eq(emailPreferences.email, email)).limit(1);
    if (pref)
        await db.update(emailPreferences).set({ marketingEnabled: p.on, productUpdatesEnabled: p.on, updatedAt: new Date(now) } as any).where(eq(emailPreferences.email, email));
    else
        await db.insert(emailPreferences).values({ email, marketingEnabled: p.on, productUpdatesEnabled: p.on, transactionalEnabled: true, updatedAt: new Date(now) } as any);
    await db.insert(consentLogs).values({ email, consentType: "product_updates", status: p.on ? "granted" : "declined", source: ("app-signup:" + p.src).slice(0, 200), ip: String(p.ip || "").slice(0, 64) || null, createdAt: new Date(now) } as any);
    return true;
}
