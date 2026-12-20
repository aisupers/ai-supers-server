export function acctNormOrigin(v: unknown, ownHosts: string[] = []): string {
    let u: URL;
    try {
        u = new URL(String(v || "").trim());
    }
    catch {
        return "";
    }
    if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash)
        return "";
    if (u.pathname !== "/" && u.pathname !== "")
        return "";
    const h = u.hostname.toLowerCase();
    if (!h.includes(".") || h === "localhost" || /^[\d.]+$/.test(h) || h.startsWith("["))
        return "";
    const own = ownHosts.map((x) => String(x || "").toLowerCase()).filter(Boolean);
    if (own.some((o) => h === o || h.endsWith("." + o)))
        return "";
    return u.origin.toLowerCase();
}
export function acctPublicJwks(publicJwk: string): Array<Record<string, any>> {
    try {
        const j = JSON.parse(publicJwk);
        const list = Array.isArray(j?.keys) ? j.keys : [j];
        return list.filter((k: any) => k && k.kty === "EC" && k.crv === "P-256" && k.x && k.y).map((k: any) => ({ kty: "EC", crv: "P-256", x: k.x, y: k.y, alg: "ES256", use: "sig", ...(k.kid ? { kid: k.kid } : {}) }));
    }
    catch {
        return [];
    }
}
export type AcctWho = {
    openId: string;
    email: string;
};
export async function acctWhoOf(home: D1Database, ws: number, memberId: number): Promise<AcctWho | null> {
    const r: any = ws > 0
        ? await home.prepare("SELECT platform_open_id o, email e FROM board_accounts WHERE workspace_id = ? AND member_id = ? LIMIT 1").bind(ws, memberId).first().catch(() => null)
        : await home.prepare("SELECT platform_open_id o, email e FROM board_internal_links WHERE member_id = ? ORDER BY last_login_at DESC LIMIT 1").bind(memberId).first().catch(() => null);
    if (!r || !r.o || !r.e)
        return null;
    return { openId: String(r.o), email: String(r.e).toLowerCase() };
}
