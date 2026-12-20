import { connDerive, ownerGate, isOwner, nowOf, parseJson, decideCore, unsealFor, classifyTool, connRow, type ConnCtx, type CachedTool, type ToolCat } from "./boardConnector";
export const TICKET_TTL_MS = 5 * 60000;
export const SITE_PUSH_ALLOW = new Set<string>();
export const HIGH_FOR_PUSH: ReadonlySet<ToolCat> = new Set<ToolCat>(["delete", "send", "money"]);
const te = new TextEncoder();
const toHex = (b: ArrayBuffer | Uint8Array) => Array.from(b instanceof Uint8Array ? b : new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
async function sha256(s: string): Promise<string> { return toHex(await crypto.subtle.digest("SHA-256", te.encode(s))); }
async function hmacKey(env: any, ws: number): Promise<CryptoKey> {
    return crypto.subtle.importKey("raw", await connDerive(String(env?.WS_CONN_ENC_KEY || ""), "dlxai-cft", ws), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export type ParsedTicket = {
    ws: number;
    id: number;
    member: number;
    exp: number;
    body: string;
    sig: string;
};
const TICKET_RE = /^t1\.(0|[1-9][0-9]{0,8})\.([1-9][0-9]{0,12})\.([1-9][0-9]{0,12})\.([1-9][0-9]{9,15})\.([0-9a-f]{64})\.([0-9a-f]{64})$/;
export function parseTicket(t: unknown): ParsedTicket | null {
    const m = TICKET_RE.exec(String(t || ""));
    if (!m)
        return null;
    return { ws: Number(m[1]), id: Number(m[2]), member: Number(m[3]), exp: Number(m[4]), body: `t1.${m[1]}.${m[2]}.${m[3]}.${m[4]}.${m[5]}`, sig: m[6] };
}
export async function confirmClass(c: ConnCtx, row: any): Promise<ToolCat> {
    let p: any;
    try {
        p = JSON.parse(await unsealFor(c.env, c.ws, String(row.payload_sealed || "")));
    }
    catch {
        return "money";
    }
    if (row.kind === "site")
        return SITE_PUSH_ALLOW.has(String(p?.tool === "run_tool" ? p?.args?.name || "" : p?.tool || "")) ? (await import("./boardConnectorSite")).siteToolCat(String(p?.tool || ""), p?.args) : "money";
    if (row.kind === "connector") {
        const conn = await connRow(c, Number(p?.c)).catch(() => null);
        if (conn?.kind === "feishu")
            return (await import("./boardConnectorFeishu")).feishuToolCat(String(p?.t || ""), p?.a);
        const cached = parseJson<CachedTool[]>(conn?.tools_cache, []).find((t) => t.name === String(p?.t || ""));
        const byName = classifyTool(String(p?.t || ""));
        const rank: Record<ToolCat, number> = { read: 0, write: 1, send: 2, delete: 3, money: 4 };
        return cached && rank[cached.cat] >= rank[byName] ? cached.cat : byName;
    }
    return "money";
}
export async function ticketIssue(c: ConnCtx, b: any): Promise<{
    status: number;
    body: any;
}> {
    const g = ownerGate(c, "开通知按钮票");
    if (g)
        return g;
    const id = Math.floor(Number(b?.id));
    const row: any = await c.wdb.prepare("SELECT id, kind, status, expires_at, payload_sealed FROM ws_confirms WHERE id = ?").bind(id).first();
    const t = nowOf(c);
    if (!row || row.status !== "pending" || Number(row.expires_at) < t)
        return { status: 404, body: { error: "这条确认已经处理过或过期了" } };
    if (HIGH_FOR_PUSH.has(await confirmClass(c, row)))
        return { status: 403, body: { error: "删除 / 发信 / 动钱 / 网站要求确认的这几类要打开 App 点，通知上不给按钮", reason: "high_risk" } };
    const exp = Math.min(t + TICKET_TTL_MS, Number(row.expires_at));
    const rnd = toHex(crypto.getRandomValues(new Uint8Array(32)));
    const body = `t1.${Math.floor(c.ws || 0)}.${id}.${Number(c.who.memberId)}.${exp}.${rnd}`;
    const sig = toHex(await crypto.subtle.sign("HMAC", await hmacKey(c.env, c.ws), te.encode(body)));
    const ticket = `${body}.${sig}`;
    await c.wdb.prepare("INSERT INTO ws_confirm_tickets (hash, confirm_id, member_id, expires_at, used_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)")
        .bind(await sha256(ticket), id, Number(c.who.memberId), exp, t).run();
    return { status: 200, body: { ok: true, ticket, expiresAt: exp } };
}
export async function ticketRedeem(c: Omit<ConnCtx, "who" | "viaMcp">, b: any): Promise<{
    status: number;
    body: any;
}> {
    const bad = { status: 403, body: { error: "这个按钮已经失效了，打开 App 再点", reason: "ticket" } };
    const approve = b?.decision === "approve";
    if (!approve && b?.decision !== "deny")
        return { status: 400, body: { error: "decision 要是 approve 或 deny" } };
    const p = parseTicket(b?.ticket);
    const t = c.now ? c.now() : Date.now();
    if (!p || p.ws !== Math.floor(c.ws || 0) || p.exp < t)
        return bad;
    let okSig = false;
    try {
        okSig = await crypto.subtle.verify("HMAC", await hmacKey(c.env, c.ws), Uint8Array.from(p.sig.match(/../g)!.map((h) => parseInt(h, 16))), te.encode(p.body));
    }
    catch {
        okSig = false;
    }
    if (!okSig)
        return bad;
    const claim = await c.wdb.prepare("UPDATE ws_confirm_tickets SET used_at = ? WHERE hash = ? AND used_at IS NULL AND expires_at >= ? AND confirm_id = ? AND member_id = ?")
        .bind(t, await sha256(String(b.ticket)), t, p.id, p.member).run();
    if (Number((claim as any)?.meta?.changes || 0) !== 1)
        return bad;
    const m: any = await c.wdb.prepare("SELECT id, name, kind, status FROM board_members WHERE id = ?").bind(p.member).first();
    if (!m || m.status !== "active" || m.kind !== "boss")
        return bad;
    const ctx: ConnCtx = { ...c, who: { memberId: Number(m.id), name: String(m.name || ""), kind: "boss" } as any, viaMcp: false };
    if (!isOwner(ctx.who))
        return bad;
    const row: any = await c.wdb.prepare("SELECT id, kind, payload_sealed FROM ws_confirms WHERE id = ?").bind(p.id).first();
    if (!row || HIGH_FOR_PUSH.has(await confirmClass(ctx, row)))
        return bad;
    return decideCore(ctx, p.id, approve);
}
