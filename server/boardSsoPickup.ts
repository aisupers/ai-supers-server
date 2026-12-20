export const PICKUP_PREFIX = "pk-";
export const PICKUP_TTL_MS = 10 * 60000;
export const PICKUP_V_RE = /^[A-Za-z0-9_-]{43}$/;
export function b64url(buf: ArrayBuffer | Uint8Array): string {
    const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = "";
    for (const x of a)
        s += String.fromCharCode(x);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function pickupHash(v: string): Promise<string> {
    return b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
}
export function pickupHashOfState(cst: unknown): string {
    const s = String(cst || "");
    return s.startsWith(PICKUP_PREFIX) && /^[A-Za-z0-9_-]{43}$/.test(s.slice(PICKUP_PREFIX.length)) ? s.slice(PICKUP_PREFIX.length) : "";
}
