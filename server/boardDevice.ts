export const PIN_MAX_FAILS = 5;
export const PIN_ITERATIONS = 100000;
export function pinProblem(pin: string): string | null {
    if (!/^\d{6}$/.test(pin))
        return "要 6 位数字";
    if (/^(\d)\1{5}$/.test(pin))
        return "6 位数字不能都一样";
    if ("0123456789".includes(pin) || "9876543210".includes(pin))
        return "别用顺着数的（123456 这种）";
    return null;
}
export function randHex(bytes: number): string {
    const raw = new Uint8Array(bytes);
    crypto.getRandomValues(raw);
    return [...raw].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export async function hashPin(pin: string, saltHex: string, iterations = PIN_ITERATIONS): Promise<string> {
    const salt = new Uint8Array((saltHex.match(/../g) || []).map((h) => parseInt(h, 16)));
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
    return [...new Uint8Array(bits)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export function sameHex(a: string, b: string): boolean {
    if (a.length !== b.length)
        return false;
    let d = 0;
    for (let i = 0; i < a.length; i++)
        d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
export function afterFail(fails: number): {
    fails: number;
    revoke: boolean;
    left: number;
} {
    const n = Math.max(0, Number(fails) || 0) + 1;
    return { fails: n, revoke: n >= PIN_MAX_FAILS, left: Math.max(0, PIN_MAX_FAILS - n) };
}
