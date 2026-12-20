export type OutboundCheck = {
    ok: true;
    url: URL;
} | {
    ok: false;
    reason: string;
};
export interface OutboundOpts {
    allowHttp?: boolean;
}
const ALLOWED_PORTS = new Set(["", "80", "443", "8080", "8443"]);
const BLOCKED_SUFFIXES = ["localhost", "local", "internal", "lan", "home.arpa", "localdomain"];
const WILDCARD_DNS_SUFFIXES = [
    "nip.io", "sslip.io", "xip.io", "nip.direct", "traefik.me", "localtest.me", "lvh.me", "vcap.me",
    "local.gd", "localho.st", "localh.st", "lacolhost.com", "fuf.me", "1u.ms", "rbndr.us", "rebind.network", "backname.io",
];
function parseIpv4Loose(host: string): number[] | null {
    const parts = host.split(".");
    if (parts.length > 4 || parts.some((p) => p === ""))
        return null;
    const nums: number[] = [];
    for (const p of parts) {
        let n: number;
        if (/^0x[0-9a-f]*$/i.test(p))
            n = p.length === 2 ? 0 : parseInt(p.slice(2), 16);
        else if (/^0[0-7]+$/.test(p))
            n = parseInt(p.slice(1), 8);
        else if (/^\d+$/.test(p))
            n = parseInt(p, 10);
        else
            return null;
        if (!Number.isFinite(n))
            return null;
        nums.push(n);
    }
    const last = nums.pop()!;
    if (nums.some((n) => n > 255))
        return null;
    const restBytes = 4 - nums.length;
    if (last >= 2 ** (8 * restBytes))
        return null;
    const out = [...nums];
    for (let i = restBytes - 1; i >= 0; i--)
        out.push(Math.floor(last / 2 ** (8 * i)) % 256);
    return out;
}
function blockedIpv4(o: number[]): string | null {
    const [a, b, c] = o;
    if (a === 0)
        return "0.0.0.0/8（本机）";
    if (a === 127)
        return "回环地址（本机）";
    if (a === 10)
        return "内网地址（10.x）";
    if (a === 172 && b >= 16 && b <= 31)
        return "内网地址（172.16–31.x）";
    if (a === 192 && b === 168)
        return "内网地址（192.168.x）";
    if (a === 169 && b === 254)
        return "链路本地 / 云主机元数据地址（169.254.x）";
    if (a === 100 && b >= 64 && b <= 127)
        return "运营商内网地址（100.64–127.x）";
    if (a === 192 && b === 0 && (c === 0 || c === 2))
        return "保留地址";
    if (a === 198 && (b === 18 || b === 19))
        return "保留地址（测试网段）";
    if (a === 198 && b === 51 && c === 100)
        return "保留地址（文档网段）";
    if (a === 203 && b === 0 && c === 113)
        return "保留地址（文档网段）";
    if (a >= 224)
        return "组播 / 保留 / 广播地址";
    return null;
}
export function checkOutboundUrl(raw: string, opts: OutboundOpts = {}): OutboundCheck {
    const allowHttp = opts.allowHttp !== false;
    const s = String(raw ?? "").trim();
    if (!s)
        return { ok: false, reason: "网址是空的" };
    let u: URL;
    try {
        u = new URL(s);
    }
    catch {
        return { ok: false, reason: "网址格式不对" };
    }
    if (u.protocol !== "https:" && !(allowHttp && u.protocol === "http:")) {
        return { ok: false, reason: allowHttp ? "网址只能是 http:// 或 https:// 开头" : "网址只能是 https:// 开头" };
    }
    if (u.username || u.password)
        return { ok: false, reason: "网址里不能带账号密码（xxx:yyy@ 这种写法）" };
    if (!ALLOWED_PORTS.has(u.port))
        return { ok: false, reason: `不支持 ${u.port} 端口，只能用默认端口或 80 / 443 / 8080 / 8443` };
    const host = u.hostname.toLowerCase().replace(/\.+$/, "");
    if (!host)
        return { ok: false, reason: "网址里没有域名" };
    if (host.startsWith("[") || host.includes(":"))
        return { ok: false, reason: "不支持 IPv6 直连地址，请用域名" };
    const v4 = parseIpv4Loose(host);
    if (v4) {
        const why = blockedIpv4(v4);
        if (why)
            return { ok: false, reason: `不能访问${why}，内网地址不支持` };
        return { ok: true, url: u };
    }
    if (/^[0-9.]+$/.test(host) || /^(0x[0-9a-f]*|\d+)(\.(0x[0-9a-f]*|\d+))*$/i.test(host)) {
        return { ok: false, reason: "IP 地址写法不对" };
    }
    for (const suf of BLOCKED_SUFFIXES) {
        if (host === suf || host.endsWith("." + suf))
            return { ok: false, reason: `${host} 是内网 / 本机域名，不支持` };
    }
    if (!host.includes("."))
        return { ok: false, reason: `${host} 不是公网域名（没有后缀），内网机器名不支持` };
    for (const suf of WILDCARD_DNS_SUFFIXES) {
        if (host === suf || host.endsWith("." + suf))
            return { ok: false, reason: `${suf} 这类「域名里写 IP、解析到任意地址」的服务不支持，请用正常的公网域名` };
    }
    const labels = host.split(".");
    const embedded = [labels.slice(0, 4).join("."), labels[0].replace(/-/g, ".")]
        .filter((x) => /^\d{1,3}(\.\d{1,3}){3}$/.test(x)).map((x) => x.split(".").map(Number));
    for (const o of embedded) {
        if (o.every((n) => n <= 255)) {
            const why = blockedIpv4(o);
            if (why)
                return { ok: false, reason: `域名里带着${why}，不支持` };
        }
    }
    return { ok: true, url: u };
}
export class OutboundUrlError extends Error {
    constructor(message: string) { super(message); this.name = "OutboundUrlError"; }
}
export function isOutboundUrlError(e: unknown): e is OutboundUrlError {
    return !!e && (e as any).name === "OutboundUrlError";
}
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const CREDENTIAL_HEADERS = ["authorization", "proxy-authorization", "cookie"];
export async function safeFetch(raw: string, init: RequestInit = {}, opts: OutboundOpts & {
    maxRedirects?: number;
    allowHost?: (u: URL) => boolean;
} = {}): Promise<Response> {
    const maxRedirects = opts.maxRedirects ?? 3;
    let current = raw;
    let method = String(init.method || "GET").toUpperCase();
    let body = init.body;
    let headers = new Headers(init.headers || {});
    for (let hop = 0;; hop++) {
        const chk = checkOutboundUrl(current, opts);
        if (!chk.ok)
            throw new OutboundUrlError(hop === 0 ? chk.reason : `对方网址跳转到了不允许的地址：${chk.reason}`);
        if (opts.allowHost && !opts.allowHost(chk.url))
            throw new OutboundUrlError(hop === 0 ? "这个网址不在允许的范围里" : "跳转到了别的网站，不跟");
        const resp = await fetch(chk.url.toString(), { ...init, method, body, headers, redirect: "manual" });
        if (!REDIRECT_CODES.has(resp.status))
            return resp;
        const loc = resp.headers.get("location");
        if (!loc)
            return resp;
        try {
            await resp.body?.cancel();
        }
        catch { }
        if (hop >= maxRedirects)
            throw new OutboundUrlError(`对方网址跳转次数太多（超过 ${maxRedirects} 次）`);
        let next: URL;
        try {
            next = new URL(loc, chk.url);
        }
        catch {
            throw new OutboundUrlError("对方网址返回的跳转地址格式不对");
        }
        if (next.origin !== chk.url.origin) {
            headers = new Headers(headers);
            for (const h of CREDENTIAL_HEADERS)
                headers.delete(h);
        }
        if (resp.status === 303 || ((resp.status === 301 || resp.status === 302) && method === "POST")) {
            if (method !== "HEAD")
                method = "GET";
            body = undefined;
            headers = new Headers(headers);
            headers.delete("content-type");
        }
        current = next.toString();
    }
}
