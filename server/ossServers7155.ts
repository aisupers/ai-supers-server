export type ServerAccess = "owner" | "backup" | "read" | null;
const te = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmacHex(key: string, msg: string): Promise<string> {
    const k = await crypto.subtle.importKey("raw", te.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return hex(await crypto.subtle.sign("HMAC", k, te.encode(msg)));
}
const sha256hex = async (s: string) => hex(await crypto.subtle.digest("SHA-256", te.encode(s)));
export const keeperKeyOf = (ticketSecret: string) => hmacHex(String(ticketSecret), "aisupers-keeper-v1");
export async function keeperSignOf(key: string, ts: string, method: string, path: string, body = ""): Promise<string> {
    return hmacHex(key, `${ts}\n${method.toUpperCase()}\n${path}\n${await sha256hex(body)}`);
}
const seen = new Set<string>();
export async function keeperVerifyOf(key: string, h: {
    ts?: string | null;
    sig?: string | null;
}, method: string, path: string, body: string, now = Date.now()): Promise<boolean> {
    const ts = String(h.ts || ""), sig = String(h.sig || "");
    if (!key || !/^\d{10}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig) || Math.abs(now - Number(ts) * 1000) > 120000)
        return false;
    const want = await keeperSignOf(key, ts, method, path, body);
    let d = 0;
    for (let i = 0; i < 64; i++)
        d |= want.charCodeAt(i) ^ sig.charCodeAt(i);
    if (d !== 0 || seen.has(sig))
        return false;
    seen.add(sig);
    if (seen.size > 2000)
        seen.delete(seen.values().next().value as string);
    return true;
}
export function keeperBase(env: any): string {
    const u = String(env?.OSS_KEEPER_URL || "").trim().replace(/\/+$/, "");
    return /^http:\/\/([a-z0-9-]+\.internal|127\.0\.0\.1)(:\d{2,5})?$/.test(u) ? u : "";
}
export async function keeperCall(env: any, method: "GET" | "POST", path: string, body?: unknown, f: typeof fetch = fetch, now = Date.now()): Promise<{
    status: number;
    body: any;
    res?: Response;
}> {
    const base = keeperBase(env), secret = String(env?.BOARD_TICKET_SECRET || "");
    if (!base || !/^[0-9a-f]{64}$/.test(secret))
        return { status: 200, body: { unavailable: true } };
    const raw = body === undefined ? "" : JSON.stringify(body), ts = String(Math.floor(now / 1000));
    const sig = await keeperSignOf(await keeperKeyOf(secret), ts, method, path, raw);
    const r = await f(base + path, { method, headers: { "content-type": "application/json", "x-keeper-ts": ts, "x-keeper-sig": sig }, body: method === "POST" ? raw : undefined, signal: AbortSignal.timeout(path.startsWith("/backup/file") ? 30 * 60000 : 20000) }).catch(() => null);
    if (!r)
        return { status: 502, body: { error: "keeper_unreachable" } };
    if (path.startsWith("/backup/file") && r.ok)
        return { status: 200, body: null, res: r };
    return { status: r.status, body: await r.json().catch(() => ({})) };
}
export async function ossOwnerSeat(control: D1Database): Promise<{
    ws: number;
    memberId: number;
} | null> {
    const sub: any = await control.prepare("SELECT v FROM oss_kv WHERE k = 'owner_sub'").first().catch(() => null);
    if (!sub?.v)
        return null;
    const acc: any = await control.prepare("SELECT workspace_id, member_id FROM board_accounts WHERE platform_open_id = ? ORDER BY created_at LIMIT 1").bind("oss:" + String(sub.v)).first().catch(() => null);
    return acc ? { ws: Number(acc.workspace_id), memberId: Number(acc.member_id) } : null;
}
export function serverAccess(a: {
    who: {
        ws?: number | null;
        memberId?: number | null;
        kind?: string;
        observer?: boolean;
    } | null;
    seat: {
        ws: number;
        memberId: number;
    } | null;
    sessionReal: boolean;
    viaMcp: boolean;
    viaPlugin: boolean;
}): ServerAccess {
    const { who, seat } = a;
    if (!who || !seat || a.viaMcp || a.viaPlugin)
        return null;
    if (Number(who.ws) !== seat.ws)
        return null;
    if (who.kind === "甲方" || who.observer)
        return null;
    const isOwner = Number(who.memberId) === seat.memberId && who.kind === "boss";
    if (isOwner && a.sessionReal)
        return "owner";
    if (who.kind === "manager" && a.sessionReal)
        return "backup";
    return "read";
}
export const DL_TTL_MS = 10 * 60000;
const b64u = (s: string) => btoa(String.fromCharCode(...te.encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
export const BACKUP_ID_RE = /^aisupers-\d{8}-\d{6}\.tar\.gz$/;
export async function dlTicketMake(secret: string, p: {
    id: string;
    where: "local" | "cloud";
    mid: number;
}, now = Date.now()): Promise<string> {
    const body = b64u(JSON.stringify({ i: p.id, w: p.where, m: p.mid, e: now + DL_TTL_MS }));
    return body + "." + (await hmacHex(await hmacHex(secret, "aisupers-backup-dl-v1"), body));
}
const usedTickets = new Map<string, number>();
export async function dlTicketUse(secret: string, t: string, now = Date.now()) {
    const r = await dlTicketRead(secret, t, now);
    if (!r)
        return null;
    for (const [k, e] of usedTickets)
        if (e <= now)
            usedTickets.delete(k);
    const sig = String(t).split(".")[1];
    if (usedTickets.has(sig))
        return null;
    usedTickets.set(sig, now + DL_TTL_MS);
    return r;
}
export async function dlTicketRead(secret: string, t: string, now = Date.now()): Promise<{
    id: string;
    where: "local" | "cloud";
    mid: number;
} | null> {
    const m = /^([A-Za-z0-9_-]{10,400})\.([0-9a-f]{64})$/.exec(String(t || ""));
    if (!m || !secret)
        return null;
    const want = await hmacHex(await hmacHex(secret, "aisupers-backup-dl-v1"), m[1]);
    let d = 0;
    for (let i = 0; i < 64; i++)
        d |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
    if (d !== 0)
        return null;
    try {
        const j = JSON.parse(unb64u(m[1]));
        if (!(Number(j.e) > now) || !BACKUP_ID_RE.test(String(j.i)) || (j.w !== "local" && j.w !== "cloud"))
            return null;
        return { id: String(j.i), where: j.w, mid: Number(j.m) };
    }
    catch {
        return null;
    }
}
export function keeperNoticeText(b: any): string | null {
    if (b?.event === "platform_restarted")
        return "🔌 工作台服务刚才连续 3 次没响应，已自动重启，现在恢复正常。\nThe workspace service stopped answering and was restarted automatically — it is back to normal.";
    return null;
}
