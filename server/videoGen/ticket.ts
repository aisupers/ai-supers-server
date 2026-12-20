export type TicketWho = {
    memberId: number;
    name: string;
    kind: string;
    ws: number | null;
    email?: string;
    uid?: string;
};
export const UID_RE = /^u_[0-9a-f]{16}$/;
export const TICKET_TTL_MS = 60000;
export const SESSION_TTL_MS = 12 * 3600000;
const enc = new TextEncoder();
const b64u = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
async function mac(key: string, purpose: string, body: string): Promise<string> {
    const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", k, enc.encode(purpose + "." + body));
    return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function eq(a: string, b: string) { if (a.length !== b.length)
    return false; let d = 0; for (let i = 0; i < a.length; i++)
    d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
export async function sign(key: string, purpose: "ticket" | "session", who: TicketWho, ttl: number, now = Date.now()): Promise<string> {
    if (!key || key.length < 32)
        throw new Error("签名钥匙没配");
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const body = b64u(JSON.stringify({ m: who.memberId, n: String(who.name || "").slice(0, 40), k: String(who.kind || "").slice(0, 20), w: who.ws ?? null, ...(who.uid ? { e: String(who.email || "").slice(0, 200), u: who.uid } : {}), x: now + ttl, j: nonce }));
    return body + "." + (await mac(key, purpose, body));
}
export async function verify(key: string, purpose: "ticket" | "session", token: string, now = Date.now()): Promise<{
    who: TicketWho;
    nonce: string;
    exp: number;
} | null> {
    if (!key || key.length < 32 || typeof token !== "string" || token.length > 600)
        return null;
    const i = token.lastIndexOf(".");
    if (i <= 0)
        return null;
    const body = token.slice(0, i), sig = token.slice(i + 1);
    if (!/^[A-Za-z0-9_-]+$/.test(body) || !/^[0-9a-f]{64}$/.test(sig))
        return null;
    if (!eq(sig, await mac(key, purpose, body)))
        return null;
    let p: any;
    try {
        p = JSON.parse(unb64u(body));
    }
    catch {
        return null;
    }
    const exp = Number(p?.x);
    if (!Number.isFinite(exp) || exp < now)
        return null;
    const memberId = Number(p?.m);
    if (!Number.isInteger(memberId) || memberId < 0 || !/^[0-9a-f]{32}$/.test(String(p?.j)))
        return null;
    if (memberId === 0) {
        if (p.k !== "customer" || !UID_RE.test(String(p.u || "")))
            return null;
        return { who: { memberId: 0, name: String(p.n || ""), kind: "customer", ws: null, email: String(p.e || ""), uid: String(p.u) }, nonce: String(p.j), exp };
    }
    if (p.k === "customer")
        return null;
    return { who: { memberId, name: String(p.n || ""), kind: String(p.k || ""), ws: p.w == null ? null : Number(p.w) }, nonce: String(p.j), exp };
}
export async function uidOf(openId: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", enc.encode("vg-uid:" + openId));
    return "u_" + [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
