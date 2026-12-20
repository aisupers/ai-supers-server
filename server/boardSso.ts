import { SignJWT, importJWK, jwtVerify, type JWK } from "jose";
import { isWsTier, type WsTier } from "../shared/wsTiers";
export const BOARD_SSO_AUD = "board-sso";
export type BoardTicket = {
    openId: string;
    email: string;
    name: string;
    paid: boolean;
    jti: string;
    exp: number;
    site?: SiteClaim;
    cst?: string;
    via?: TicketVia;
    tier?: WsTier;
};
export type SiteClaim = {
    tenantId: string;
    siteName: string;
    role: string;
    paid?: boolean;
};
export type TicketVia = "client" | "web" | "page" | "pay";
export async function signBoardTicket(privateJwk: string, t: {
    openId: string;
    email: string;
    name: string;
    paid: boolean;
    site?: SiteClaim;
    clientState?: string;
    via?: TicketVia;
    tier?: WsTier;
}): Promise<string> {
    const key = await importJWK(JSON.parse(privateJwk) as JWK, "EdDSA");
    const cst = t.clientState && SSO_STATE_RE.test(t.clientState) ? t.clientState : "";
    return new SignJWT({ email: t.email, name: t.name, paid: t.paid, ...(t.site ? { site: t.site } : {}), ...(cst ? { cst } : {}), ...(t.via ? { via: t.via } : {}), ...(t.tier ? { tier: t.tier } : {}) })
        .setProtectedHeader({ alg: "EdDSA" }).setSubject(t.openId).setAudience(BOARD_SSO_AUD)
        .setIssuedAt().setExpirationTime("10m").setJti(crypto.randomUUID()).sign(key);
}
export async function verifyBoardTicket(publicJwk: string, ticket: string): Promise<BoardTicket | null> {
    try {
        const key = await importJWK(JSON.parse(publicJwk) as JWK, "EdDSA");
        const { payload: p } = await jwtVerify(ticket, key, { audience: BOARD_SSO_AUD, algorithms: ["EdDSA"] });
        if (!p.sub || !p.jti || !p.exp)
            return null;
        const st: any = (p as any).site;
        const site = st && typeof st.tenantId === "string" && st.tenantId ? { tenantId: st.tenantId, siteName: String(st.siteName || ""), role: String(st.role || ""), paid: st.paid === true } : undefined;
        const cst = typeof (p as any).cst === "string" && SSO_STATE_RE.test((p as any).cst) ? String((p as any).cst) : "";
        const via = ["client", "web", "page", "pay"].includes((p as any).via) ? (p as any).via as TicketVia : undefined;
        const tier = isWsTier((p as any).tier) ? (p as any).tier as WsTier : undefined;
        return { openId: String(p.sub), email: String((p as any).email || "").toLowerCase(), name: String((p as any).name || ""), paid: (p as any).paid === true, jti: String(p.jti), exp: Number(p.exp), ...(site ? { site } : {}), ...(cst ? { cst } : {}), ...(via ? { via } : {}), ...(tier ? { tier } : {}) };
    }
    catch {
        return null;
    }
}
export const SSO_STATE_RE = /^[A-Za-z0-9_-]{22,128}$/;
export function ssoTicketStateOk(t: {
    cst?: string;
    via?: string;
}, presented: unknown, src?: unknown): boolean {
    if (t.via === "pay")
        return false;
    const fromClient = src === "client";
    if (!(fromClient && t.via === "client") && !t.cst)
        return false;
    if (!fromClient && !(typeof presented === "string" && presented))
        return false;
    return ssoStateOk(t.cst, presented);
}
export function ssoStateOk(ticketCst: string | undefined, presented: unknown): boolean {
    const a = String(ticketCst || ""), b = typeof presented === "string" ? presented : "";
    if (!a && !b)
        return true;
    if (!a || !b || a.length !== b.length)
        return false;
    let d = 0;
    for (let i = 0; i < a.length; i++)
        d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
export const SSO_ERR_CODES = ["off", "imp", "acct", "verify", "fail"] as const;
export type SsoErrCode = typeof SSO_ERR_CODES[number];
export const BOARD_EMBED_AUD = "board-embed";
export const EMBED_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
export async function signEmbedGrant(privateJwk: string, host: string, tenantId: string): Promise<string> {
    const key = await importJWK(JSON.parse(privateJwk) as JWK, "EdDSA");
    return new SignJWT({ host, tid: tenantId }).setProtectedHeader({ alg: "EdDSA" }).setAudience(BOARD_EMBED_AUD).setIssuedAt().setExpirationTime("1h").sign(key);
}
export async function verifyEmbedGrant(publicJwk: string, grant: string): Promise<{
    host: string;
    tenantId: string;
} | null> {
    try {
        const key = await importJWK(JSON.parse(publicJwk) as JWK, "EdDSA");
        const { payload } = await jwtVerify(grant, key, { audience: BOARD_EMBED_AUD, algorithms: ["EdDSA"] });
        const host = String((payload as any).host || "").toLowerCase(), tenantId = String((payload as any).tid || "");
        return EMBED_HOST_RE.test(host) && tenantId ? { host, tenantId } : null;
    }
    catch {
        return null;
    }
}
