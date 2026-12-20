function md5Bytes(bytes: Uint8Array): string {
    const K = new Uint32Array(64);
    for (let i = 0; i < 64; i++)
        K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
    const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
    const len = bytes.length;
    const padded = new Uint8Array((((len + 8) >>> 6) + 1) << 6);
    padded.set(bytes);
    padded[len] = 0x80;
    const bitLenLo = (len * 8) >>> 0;
    const bitLenHi = Math.floor(len / 0x20000000) >>> 0;
    const n = padded.length;
    padded[n - 8] = bitLenLo & 0xff;
    padded[n - 7] = (bitLenLo >>> 8) & 0xff;
    padded[n - 6] = (bitLenLo >>> 16) & 0xff;
    padded[n - 5] = (bitLenLo >>> 24) & 0xff;
    padded[n - 4] = bitLenHi & 0xff;
    padded[n - 3] = (bitLenHi >>> 8) & 0xff;
    padded[n - 2] = (bitLenHi >>> 16) & 0xff;
    padded[n - 1] = (bitLenHi >>> 24) & 0xff;
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const M = new Uint32Array(16);
    for (let off = 0; off < n; off += 64) {
        for (let i = 0; i < 16; i++) {
            const j = off + i * 4;
            M[i] = (padded[j] | (padded[j + 1] << 8) | (padded[j + 2] << 16) | (padded[j + 3] << 24)) >>> 0;
        }
        let A = a0, B = b0, C = c0, D = d0;
        for (let i = 0; i < 64; i++) {
            let F: number, g: number;
            if (i < 16) {
                F = (B & C) | (~B & D);
                g = i;
            }
            else if (i < 32) {
                F = (D & B) | (~D & C);
                g = (5 * i + 1) % 16;
            }
            else if (i < 48) {
                F = B ^ C ^ D;
                g = (3 * i + 5) % 16;
            }
            else {
                F = C ^ (B | ~D);
                g = (7 * i) % 16;
            }
            F = (F + A + K[i] + M[g]) >>> 0;
            A = D;
            D = C;
            C = B;
            B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) >>> 0;
        }
        a0 = (a0 + A) >>> 0;
        b0 = (b0 + B) >>> 0;
        c0 = (c0 + C) >>> 0;
        d0 = (d0 + D) >>> 0;
    }
    let hex = "";
    for (const w of [a0, b0, c0, d0])
        for (let i = 0; i < 4; i++)
            hex += ((w >>> (i * 8)) & 0xff).toString(16).padStart(2, "0");
    return hex;
}
export function md5Hex(s: string): string {
    return md5Bytes(new TextEncoder().encode(s));
}
export type XunhuParams = Record<string, string | number | null | undefined>;
export function xunhuSignString(params: XunhuParams): string {
    return Object.keys(params)
        .filter((k) => k !== "hash")
        .filter((k) => { const v = params[k]; return v !== null && v !== undefined && String(v) !== ""; })
        .sort()
        .map((k) => `${k}=${String(params[k])}`)
        .join("&");
}
export function xunhuHash(params: XunhuParams, appSecret: string): string {
    return md5Hex(xunhuSignString(params) + appSecret);
}
export function constantTimeEqual(a: string, b: string): boolean {
    const x = String(a ?? ""), y = String(b ?? "");
    let diff = x.length ^ y.length;
    const n = Math.max(x.length, y.length);
    for (let i = 0; i < n; i++)
        diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
    return diff === 0;
}
export function verifyXunhuHash(params: XunhuParams, appSecret: string): boolean {
    const got = String(params.hash ?? "").toLowerCase();
    if (!appSecret || !/^[0-9a-f]{32}$/.test(got))
        return false;
    return constantTimeEqual(xunhuHash(params, appSecret), got);
}
export function fenToYuan(fen: number): string {
    const f = Math.round(Number(fen));
    return `${Math.floor(f / 100)}.${String(f % 100).padStart(2, "0")}`;
}
export function yuanToFen(yuan: unknown): number | null {
    const s = String(yuan ?? "").trim();
    const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
    if (!m)
        return null;
    return Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0"));
}
export const MAX_CNY_FEN = 10000000;
export function isValidCnyFen(v: unknown): v is number {
    return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_CNY_FEN;
}
export const DEFAULT_GATEWAY = "api.xunhupay.com";
export function normalizeGateway(raw: unknown): string | null {
    let s = String(raw ?? "").trim().toLowerCase();
    if (!s)
        return DEFAULT_GATEWAY;
    s = s.replace(/^https:\/\//, "").replace(/\/+$/, "");
    if (!/^[a-z0-9.-]+$/.test(s))
        return null;
    if (s === "xunhupay.com" || s.endsWith(".xunhupay.com"))
        return s;
    return null;
}
export const XK = {
    appid: "xunhupay_appid",
    appsecret: "xunhupay_appsecret",
    gateway: "xunhupay_gateway",
    cnyPrices: "xunhupay_cny_prices",
} as const;
export const NO_REFUND_KEY = "checkout_no_refund_notice";
export const PLATFORM_FLAG_KEY = "xunhupay_tenants";
export function parseCnyPrices(raw: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    try {
        const o = typeof raw === "string" ? JSON.parse(raw || "{}") : raw;
        if (!o || typeof o !== "object" || Array.isArray(o))
            return out;
        for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
            if (typeof k === "string" && k && isValidCnyFen(v))
                out[k] = v;
        }
    }
    catch { }
    return out;
}
export function parseFlagTenants(raw: unknown): string[] {
    try {
        const a = JSON.parse(String(raw ?? "[]"));
        return Array.isArray(a) ? a.filter((x) => typeof x === "string" && x) : [];
    }
    catch {
        return [];
    }
}
export async function isXunhupayEnabledForTenant(): Promise<boolean> {
    try {
        const { getPlatformControlDb } = await import("./platformContext");
        const cdb: any = getPlatformControlDb();
        if (!cdb)
            return false;
        const { getCurrentTenantId } = await import("./db");
        const tid = getCurrentTenantId() || "platform";
        const row: any = await cdb.prepare("SELECT value FROM platform_settings WHERE key = ?").bind(PLATFORM_FLAG_KEY).first();
        return parseFlagTenants(row?.value).includes(tid);
    }
    catch {
        return false;
    }
}
export type XunhuConfig = {
    appid: string;
    appsecret: string;
    gateway: string;
};
export async function loadXunhuConfig(): Promise<XunhuConfig | null> {
    const { getSetting } = await import("./db");
    const appid = String((await getSetting(XK.appid)) || "").trim();
    const appsecret = String((await getSetting(XK.appsecret)) || "").trim();
    const gateway = normalizeGateway(await getSetting(XK.gateway));
    if (!appid || !appsecret || !gateway)
        return null;
    return { appid, appsecret, gateway };
}
function nonce(): string {
    const b = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function postForm(url: string, params: Record<string, string>, timeoutMs = 10000): Promise<any> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
        const r = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams(params).toString(),
            signal: ctl.signal,
        });
        const text = await r.text();
        try {
            return JSON.parse(text);
        }
        catch {
            throw new Error(`虎皮椒返回的不是 JSON（HTTP ${r.status}）`);
        }
    }
    finally {
        clearTimeout(timer);
    }
}
export type CreatePayInput = {
    tradeOrderId: string;
    totalFen: number;
    title: string;
    notifyUrl: string;
    returnUrl: string;
    callbackUrl?: string;
    type?: string;
};
export function buildPayParams(cfg: XunhuConfig, input: CreatePayInput, now: number, nonceStr: string): Record<string, string> {
    const p: Record<string, string> = {
        version: "1.1",
        appid: cfg.appid,
        trade_order_id: input.tradeOrderId,
        total_fee: fenToYuan(input.totalFen),
        title: Array.from(String(input.title || "").replace(/[\r\n]+/g, " ")).slice(0, 42).join("") || "order",
        time: String(Math.floor(now / 1000)),
        notify_url: input.notifyUrl,
        return_url: input.returnUrl,
        nonce_str: nonceStr,
        plugins: "dlxai",
    };
    if (input.callbackUrl)
        p.callback_url = input.callbackUrl;
    if (input.type)
        p.type = input.type;
    p.hash = xunhuHash(p, cfg.appsecret);
    return p;
}
export async function createXunhuPayment(cfg: XunhuConfig, input: CreatePayInput): Promise<{
    url: string;
    qrcode: string;
    openOrderId: string;
}> {
    const params = buildPayParams(cfg, input, Date.now(), nonce());
    const j = await postForm(`https://${cfg.gateway}/payment/do.html`, params);
    if (Number(j?.errcode) !== 0) {
        throw new Error(`虎皮椒下单失败：${String(j?.errmsg || "unknown").slice(0, 120)}`);
    }
    const url = String(j?.url || "");
    if (!/^https:\/\//.test(url))
        throw new Error("虎皮椒没有返回有效的支付地址");
    const qrcode = /^https:\/\//.test(String(j?.url_qrcode || "")) ? String(j.url_qrcode) : "";
    return { url, qrcode, openOrderId: String(j?.openid ?? "") };
}
export async function queryXunhuPaid(cfg: XunhuConfig, tradeOrderId: string): Promise<{
    paid: boolean;
    transactionId: string;
    totalFen: number | null;
}> {
    const p: Record<string, string> = {
        appid: cfg.appid,
        out_trade_order: tradeOrderId,
        time: String(Math.floor(Date.now() / 1000)),
        nonce_str: nonce(),
    };
    p.hash = xunhuHash(p, cfg.appsecret);
    const j = await postForm(`https://${cfg.gateway}/payment/query.html`, p, 8000);
    if (Number(j?.errcode) !== 0)
        return { paid: false, transactionId: "", totalFen: null };
    const d = j?.data || {};
    return {
        paid: String(d.status || "") === "OD",
        transactionId: String(d.transaction_id || d.open_order_id || j?.open_order_id || ""),
        totalFen: d.total_fee !== undefined ? yuanToFen(d.total_fee) : null,
    };
}
export type NotifyDecision = {
    action: "reject";
    http: 400;
    reason: "bad_hash" | "wrong_appid" | "missing_order";
} | {
    action: "ignore";
    reason: "not_paid_status" | "unknown_order" | "already_paid";
} | {
    action: "amount_mismatch";
    expectedFen: number;
    gotFen: number | null;
} | {
    action: "capture";
    transactionId: string;
} | {
    action: "refulfill";
    transactionId: string;
};
export type PendingLike = {
    status: string;
    amountCents: number;
    currency: string;
    provider: string;
} | null;
export function decideNotify(fields: Record<string, string>, cfg: XunhuConfig, pending: PendingLike): NotifyDecision {
    if (!verifyXunhuHash(fields, cfg.appsecret))
        return { action: "reject", http: 400, reason: "bad_hash" };
    if (!constantTimeEqual(String(fields.appid || ""), cfg.appid))
        return { action: "reject", http: 400, reason: "wrong_appid" };
    if (!fields.trade_order_id)
        return { action: "reject", http: 400, reason: "missing_order" };
    if (String(fields.status || "") !== "OD")
        return { action: "ignore", reason: "not_paid_status" };
    if (!pending || pending.provider !== "xunhupay")
        return { action: "ignore", reason: "unknown_order" };
    if (pending.status === "paid")
        return { action: "ignore", reason: "already_paid" };
    const got = yuanToFen(fields.total_fee);
    if (String(pending.currency).toLowerCase() !== "cny" || got === null || got !== pending.amountCents) {
        return { action: "amount_mismatch", expectedFen: pending.amountCents, gotFen: got };
    }
    const transactionId = String(fields.transaction_id || fields.open_order_id || "").slice(0, 64);
    if (pending.status === "captured")
        return { action: "refulfill", transactionId };
    if (pending.status !== "pending")
        return { action: "ignore", reason: "unknown_order" };
    return { action: "capture", transactionId };
}
