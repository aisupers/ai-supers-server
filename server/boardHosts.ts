export function hostList(v: unknown): string[] {
    return String(v ?? "").split(",").map((x) => x.trim().toLowerCase().split(":")[0]).filter(Boolean);
}
export function reqHost(req: Request): string {
    return String(req.headers.get("host") || new URL(req.url).hostname || "").toLowerCase().split(":")[0];
}
export const DEFAULT_OSS_UI_HOST = "oss.aisiteteam.com";
export function ossUiHost(env: any): string { return String(env?.BOARD_OSS_UI_HOST || DEFAULT_OSS_UI_HOST).toLowerCase(); }
export function ossUiParent(env: any): string { return ossUiHost(env).split(".").slice(1).join("."); }
const OSS_PER_HOST_RE = /^o-[0-9a-f]{16}$/;
export function isOssUiHost(env: any, host: string): boolean {
    if (!host)
        return false;
    if (host === ossUiHost(env))
        return true;
    const i = host.indexOf(".");
    return i > 0 && OSS_PER_HOST_RE.test(host.slice(0, i)) && host.slice(i + 1) === ossUiParent(env);
}
export const OSS_OWN_PAGE: string[] = [];
async function ossHash16(origin: string): Promise<string> {
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(origin));
    return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
export async function ossOwnPageRedirect(env: any, host: string, path: string, ossParam: string): Promise<string> {
    if (!isOssUiHost(env, host) || !/^\/board\/?$/.test(path))
        return "";
    let origin = "";
    try {
        const u = new URL(String(ossParam || ""));
        if (u.protocol === "https:")
            origin = u.origin.toLowerCase();
    }
    catch {
        origin = "";
    }
    if (origin)
        return OSS_OWN_PAGE.includes(origin) ? origin + "/" : "";
    const sub = host.split(".")[0];
    for (const o of OSS_OWN_PAGE)
        if (sub === "o-" + (await ossHash16(o)))
            return o + "/";
    return "";
}
export async function ossUiHostFor(env: any, ossParam: string): Promise<string> {
    const base = ossUiHost(env);
    if (String(env?.BOARD_OSS_PER_HOST || "") !== "1")
        return base;
    let origin = "";
    try {
        const u = new URL(String(ossParam || ""));
        if (u.protocol === "https:" && !u.username && !u.password)
            origin = u.origin.toLowerCase();
    }
    catch {
        origin = "";
    }
    if (!origin)
        return base;
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(origin));
    const h = Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
    return `o-${h}.${ossUiParent(env)}`;
}
export const OSS_PER_HOST_MIN = [0, 9, 2];
const verCache = new Map<string, {
    ok: boolean;
    at: number;
}>();
export function ossVerOk(v: unknown): boolean {
    const m = /^(\d{1,4})\.(\d{1,4})\.(\d{1,6})/.exec(String(v || ""));
    if (!m)
        return false;
    const a = [+m[1], +m[2], +m[3]];
    for (let i = 0; i < 3; i++) {
        if (a[i] !== OSS_PER_HOST_MIN[i])
            return a[i] > OSS_PER_HOST_MIN[i];
    }
    return true;
}
const probeHits = new Map<string, {
    n: number;
    at: number;
}>();
export const OSS_PROBE_PER_MIN = 20;
function probeAllowed(ip: string, now: number): boolean {
    const k = ip || "?";
    const h = probeHits.get(k);
    if (!h || now - h.at >= 60000) {
        if (probeHits.size > 5000)
            probeHits.clear();
        probeHits.set(k, { n: 1, at: now });
        return true;
    }
    if (h.n >= OSS_PROBE_PER_MIN)
        return false;
    h.n++;
    return true;
}
export async function ossTargetHost(env: any, ossParam: string, opts: {
    sub?: boolean;
    ua?: string;
    ip?: string;
    now?: number;
    fetchImpl?: (u: string, init: any, o: any) => Promise<Response>;
} = {}): Promise<string> {
    const base = ossUiHost(env);
    const per = await ossUiHostFor(env, ossParam);
    if (per === base)
        return base;
    if (!opts.sub && /DlxAiTeam|Electron/i.test(String(opts.ua || "")))
        return base;
    let origin = "";
    try {
        origin = new URL(String(ossParam)).origin.toLowerCase();
    }
    catch {
        return base;
    }
    const now = opts.now ?? Date.now();
    const hit = verCache.get(origin);
    if (hit && now - hit.at < 5 * 60000)
        return hit.ok ? per : base;
    if (!probeAllowed(String(opts.ip || ""), now))
        return base;
    let ok = false;
    try {
        const f = opts.fetchImpl || (await import("./outboundUrl")).safeFetch;
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 3000);
        try {
            const r = await f(origin + "/api/health", { signal: ctl.signal, headers: { accept: "application/json" } }, { maxRedirects: 0 });
            const j: any = r.ok ? await r.json().catch(() => null) : null;
            ok = !!j && ossVerOk(j.version);
        }
        finally {
            clearTimeout(t);
        }
    }
    catch {
        ok = false;
    }
    if (verCache.size > 2000)
        verCache.clear();
    verCache.set(origin, { ok, at: now });
    return ok ? per : base;
}
export function clearOssVerCache() { verCache.clear(); probeHits.clear(); }
export function ossUiPathOk(method: string, path: string): boolean {
    if (method !== "GET" && method !== "HEAD")
        return false;
    return path === "/board" || /^\/board\/assets\/[A-Za-z0-9._-]+$/.test(path) || /^\/board\/icon-[0-9]+\.png$/.test(path) || path === "/board/manifest.webmanifest" || path === "/board/oss-ad.json";
}
export const DEFAULT_PLUGINS_HOST = "plugins.dlxai.ai";
export function pluginHosts(env: any): string[] {
    const main = String(env?.PLUGINS_HOST || DEFAULT_PLUGINS_HOST).toLowerCase();
    return [main, ...hostList(env?.PLUGINS_ALT_HOSTS).filter((h) => h !== main)];
}
export const isPluginHost = (env: any, host: string) => pluginHosts(env).includes(String(host || "").toLowerCase());
export function boardHosts(env: any): string[] {
    const main = String(env?.BOARD_HOST || "").toLowerCase();
    return [...(main ? [main] : []), ...hostList(env?.BOARD_ALT_HOSTS).filter((h) => h !== main)];
}
export const IOS_SHELL_UA = /DlxAiTeam-iOS\/1\.0(?![0-9])/;
export const LEGACY_PAGE_PATHS: ReadonlySet<string> = new Set(["/", "/board", "/board/", "/board/download", "/board/download/", "/board/terms", "/plaza", "/plaza/join"]);
const HOST_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
export function boardHomePath(env: any, host: string): "/" | "/board" {
    const h = String(host || "").toLowerCase().split(":")[0];
    return h && boardHosts(env).includes(h) ? "/" : "/board";
}
export function boardPublicUrl(env: any): string | null {
    const h = String(env?.BOARD_HOST || "").trim().toLowerCase();
    return HOST_RE.test(h) ? `https://${h}` : null;
}
export function legacyBoardRedirect(env: any, req: Request): string | null {
    if (req.method !== "GET" && req.method !== "HEAD")
        return null;
    const host = reqHost(req);
    const to = String(env?.BOARD_HOST || "").toLowerCase();
    if (!to || !HOST_RE.test(to) || host === to)
        return null;
    if (!hostList(env?.BOARD_LEGACY_REDIRECT_HOSTS).includes(host))
        return null;
    const u = new URL(req.url);
    if (!LEGACY_PAGE_PATHS.has(u.pathname))
        return null;
    const dest = req.headers.get("sec-fetch-dest");
    if (dest && dest !== "document")
        return null;
    if (IOS_SHELL_UA.test(req.headers.get("user-agent") || ""))
        return null;
    const path = u.pathname === "/board" || u.pathname === "/board/" ? "/" : u.pathname;
    return `https://${to}${path}${u.search}`;
}
export function legacyAdminRedirect(env: any, req: Request): string | "404" | null {
    const host = reqHost(req);
    if (!hostList(env?.ADMIN_LEGACY_HOSTS).includes(host))
        return null;
    const to = String(env?.ADMIN_HOST || "").toLowerCase();
    if (!to || !HOST_RE.test(to) || host === to)
        return "404";
    const u = new URL(req.url);
    if ((req.method === "GET" || req.method === "HEAD") && u.pathname === "/")
        return `https://${to}/${u.search}`;
    return "404";
}
export function hostConfigProblems(env: any): string[] {
    const out: string[] = [];
    const board = boardHosts(env), plugins = pluginHosts(env);
    const admin = [String(env?.ADMIN_HOST || "").toLowerCase(), ...hostList(env?.ADMIN_LEGACY_HOSTS)].filter(Boolean);
    const root = String(env?.SAAS_ROOT_DOMAIN || "dlxai.ai").toLowerCase();
    if (!board.length)
        out.push("BOARD_HOST 没配");
    for (const h of [...board, ...plugins, ...admin])
        if (!HOST_RE.test(h))
            out.push(`域名写法不对：${h}`);
    for (const p of plugins) {
        if (board.includes(p))
            out.push(`插件域名 ${p} 和工作台域名重了`);
        if (admin.includes(p))
            out.push(`插件域名 ${p} 和管理后台域名重了`);
        if (p === root || board.some((b) => b.endsWith("." + p)))
            out.push(`插件域名 ${p} 是工作台 / 平台的上级域名`);
    }
    for (const a of admin)
        if (board.includes(a))
            out.push(`管理后台域名 ${a} 和工作台域名重了`);
    for (const l of hostList(env?.BOARD_LEGACY_REDIRECT_HOSTS)) {
        if (l === String(env?.BOARD_HOST || "").toLowerCase())
            out.push(`BOARD_LEGACY_REDIRECT_HOSTS 里有主域名 ${l}（会自己跳自己）`);
        else if (!board.includes(l))
            out.push(`BOARD_LEGACY_REDIRECT_HOSTS 里的 ${l} 不在 BOARD_ALT_HOSTS 里（老域名的接口会先断）`);
    }
    return out;
}
