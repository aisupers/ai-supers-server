export const DL_CN_DEFAULT_BASE = "https://dl-cn.dlxai.ai/";
export const BOARD_PKG_RE = /^DlxAi-Board-[0-9.]+-(mac-universal\.dmg|mac-legacy-x64\.dmg|win-x64\.exe|android\.apk|linux-(?:x64|arm64)\.(?:AppImage|deb))$/;
const OK_TTL = 5 * 60000, MISS_TTL = 60000, HEAD_TIMEOUT = 3000;
const cache = new Map<string, {
    ok: boolean;
    until: number;
}>();
export function _resetDlCnCache() { cache.clear(); }
export function dlCnBase(env: any): string {
    const raw = String(env?.DL_CN_BASE ?? "").trim();
    if (raw.toLowerCase() === "off")
        return "";
    const b = raw || DL_CN_DEFAULT_BASE;
    let u: URL;
    try {
        u = new URL(b);
    }
    catch {
        return "";
    }
    if (u.protocol !== "https:" || /(^|\.)aliyuncs\.com$/i.test(u.hostname))
        return "";
    return u.origin + (u.pathname.endsWith("/") ? u.pathname : u.pathname + "/");
}
export function wantsCn(req: Request | {
    url: string;
    headers: Headers;
    cf?: any;
}): boolean {
    let mirror = "";
    try {
        mirror = (new URL(req.url).searchParams.get("mirror") || "").toLowerCase();
    }
    catch { }
    if (mirror === "cn")
        return true;
    if (mirror === "global")
        return false;
    const cc = String((req as any).cf?.country || req.headers.get("cf-ipcountry") || "").toUpperCase();
    return cc === "CN";
}
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export type DlExpect = number | {
    size?: number;
    sha256?: string;
} | undefined;
const SHA_RE = /^[0-9a-f]{64}$/;
export async function dlCnHas(base: string, file: string, expect?: DlExpect, fetcher: Fetcher = fetch, now = Date.now()): Promise<boolean> {
    const expectSize = typeof expect === "number" ? expect : expect?.size;
    const sha0 = typeof expect === "object" && expect ? String(expect.sha256 || "").toLowerCase() : "";
    const expectSha = SHA_RE.test(sha0) ? sha0 : "";
    const key = base + file + "|" + (expectSize || "") + "|" + expectSha;
    const hit = cache.get(key);
    if (hit && hit.until > now)
        return hit.ok;
    let ok = false;
    try {
        const ac = typeof AbortController !== "undefined" ? new AbortController() : null;
        const t = ac ? setTimeout(() => ac.abort(), HEAD_TIMEOUT) : null;
        try {
            const r = await fetcher(base + file, { method: "HEAD", redirect: "manual", signal: ac?.signal, cache: "no-store" } as RequestInit);
            ok = r.status === 200;
            if (ok && expectSize)
                ok = Number(r.headers.get("content-length")) === Number(expectSize);
            const got = String(r.headers.get("x-oss-meta-sha256") || "").trim().toLowerCase();
            if (ok && expectSha && !got)
                ok = false;
            if (ok && got)
                ok = SHA_RE.test(got) && (!expectSha || got === expectSha);
        }
        finally {
            if (t)
                clearTimeout(t);
        }
    }
    catch {
        ok = false;
    }
    cache.set(key, { ok, until: now + (ok ? OK_TTL : MISS_TTL) });
    return ok;
}
export async function dlCnUrlFor(env: any, req: Request | {
    url: string;
    headers: Headers;
    cf?: any;
}, file: string, expect?: DlExpect, fetcher?: Fetcher): Promise<string | null> {
    if (!BOARD_PKG_RE.test(file))
        return null;
    if (!wantsCn(req))
        return null;
    const base = dlCnBase(env);
    if (!base)
        return null;
    return (await dlCnHas(base, file, expect, fetcher)) ? base + file : null;
}
export function dlCnRedirect(to: string): Response {
    return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
