export const APP_INVITE_BASE = "https://aisupers.app/";
export const APP_SITE_HOSTS = ["aisupers.app", "www.aisupers.app", "aiteam.dlxai.ai", "www.aiteam.dlxai.ai"];
export const APP_BOARD_HOSTS = ["team.dlxai.ai", "ai.aisupers.app", "aiteam.dlxai.ai", "www.aiteam.dlxai.ai", "aisupers.app", "www.aisupers.app", "dlxai.ai", "www.dlxai.ai"];
export const APP_LEAD_COOKIE = "app_aff";
export function leadCookieDomain(host: string): string {
    const h = String(host || "").toLowerCase().split(":")[0];
    if (!/^[a-z0-9.-]+$/.test(h) || /^[0-9.]+$/.test(h))
        return "";
    const parts = h.split(".").filter(Boolean);
    if (parts.length < 2)
        return "";
    return "." + parts.slice(-2).join(".");
}
export function cleanLeadPart(x: unknown): string | null {
    const t = typeof x === "string" ? x.trim().slice(0, 80) : "";
    return t && /^[A-Za-z0-9_.-]+$/.test(t) ? t : null;
}
export type AppLead = {
    ref: string | null;
    clickId: string | null;
    visitorUuid: string | null;
};
export function cleanAppLead(v: any): AppLead {
    return { ref: cleanLeadPart(v?.ref), clickId: cleanLeadPart(v?.clickId), visitorUuid: cleanLeadPart(v?.visitorUuid) };
}
export function appInviteLink(code: string | null | undefined): string {
    const c = cleanLeadPart(code);
    return c ? `${APP_INVITE_BASE}?ref=${encodeURIComponent(c)}` : APP_INVITE_BASE;
}
export const APP_WEB_HOSTS = ["ai.aisupers.app", "team.dlxai.ai"];
export function isAppBoardUrl(href: string, base?: string): boolean {
    try {
        const u = new URL(href, base || "https://invalid.local/");
        if (u.protocol !== "https:" && u.protocol !== "http:")
            return false;
        const h = u.hostname.toLowerCase();
        return (APP_BOARD_HOSTS.includes(h) && /^\/board(\/|$)/.test(u.pathname)) || (APP_WEB_HOSTS.includes(h) && u.pathname === "/");
    }
    catch {
        return false;
    }
}
export function withAppLead(href: string, lead: AppLead | null | undefined, base?: string): string {
    if (!lead || !isAppBoardUrl(href, base))
        return href;
    const l = cleanAppLead(lead);
    if (!l.ref && !l.clickId && !l.visitorUuid)
        return href;
    try {
        const u = new URL(href, base || "https://invalid.local/");
        const put = (k: string, v: string | null) => { if (v && !u.searchParams.has(k))
            u.searchParams.set(k, v); };
        put("ref", l.ref);
        put("aff_click", l.clickId);
        put("vid", l.visitorUuid);
        return u.toString();
    }
    catch {
        return href;
    }
}
export function affRefCookieValue(lead: AppLead): string {
    return [lead.ref, lead.clickId, lead.visitorUuid].map((x) => encodeURIComponent(String(x || ""))).join("~");
}
export function parseAffRefCookie(cookieHeader: string | null | undefined, name = "aff_ref"): AppLead | null {
    if (!/^[a-z_]+$/.test(name))
        return null;
    const raw = String(cookieHeader || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))?.[1] || "";
    if (!raw)
        return null;
    const [ref, clickId, visitorUuid] = raw.split("~").map((x) => { try {
        return decodeURIComponent(x || "");
    }
    catch {
        return "";
    } });
    const l = cleanAppLead({ ref, clickId, visitorUuid });
    return l.ref || l.clickId || l.visitorUuid ? l : null;
}
export function platformAffRefHost(host: string): boolean {
    const h = String(host || "").toLowerCase().split(":")[0];
    return h === "dlxai.ai" || h.endsWith(".dlxai.ai");
}
export function pickAppLead(o: {
    page?: any;
    cookieHeader?: string | null;
    host: string;
}): AppLead | null {
    const p = cleanAppLead(o.page || {});
    if (p.ref || p.clickId || p.visitorUuid)
        return p;
    return parseAffRefCookie(o.cookieHeader, APP_LEAD_COOKIE) || (platformAffRefHost(o.host) ? parseAffRefCookie(o.cookieHeader) : null);
}
export type InviteEarnRow = {
    currency: string;
    unclaimedCents: number;
    unclaimedBy: string | null;
    frozenCents: number;
    availableCents: number;
    requestedCents: number;
    paidCents: number;
};
export function cleanInviteExtra(j: any): {
    paidMember: boolean;
    rate: number | null;
    earn: InviteEarnRow[];
} {
    const n = (x: any) => { const v = Math.floor(Number(x)); return Number.isFinite(v) && v > 0 ? Math.min(v, 1e12) : 0; };
    const earn: InviteEarnRow[] = (Array.isArray(j?.earn) ? j.earn : []).slice(0, 6).map((e: any) => ({
        currency: /^[a-z]{3}$/.test(String(e?.currency || "").toLowerCase()) ? String(e.currency).toLowerCase() : "usd",
        unclaimedCents: n(e?.unclaimedCents), unclaimedBy: /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:.]+Z$/.test(String(e?.unclaimedBy || "")) ? String(e.unclaimedBy) : null,
        frozenCents: n(e?.frozenCents), availableCents: n(e?.availableCents), requestedCents: n(e?.requestedCents), paidCents: n(e?.paidCents),
    }));
    const r = Number(j?.rate);
    return { paidMember: j?.paidMember === true, rate: Number.isFinite(r) && r >= 0 && r <= 1 ? r : null, earn };
}
