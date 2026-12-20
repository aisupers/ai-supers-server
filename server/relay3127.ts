const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6 = /^[0-9a-f:]{2,39}$/i;
function sameStr(a: string, b: string): boolean {
    if (!a || !b || a.length !== b.length)
        return false;
    let d = 0;
    for (let i = 0; i < a.length; i++)
        d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
export function relayRewrite(req: Request, secret: string | undefined): Request {
    const h = req.headers;
    const tag = h.get("x-dlxai-relay"), ip = h.get("x-dlxai-client-ip");
    if (tag == null && ip == null && h.get("x-dlxai-via-relay") == null)
        return req;
    const nh = new Headers(h);
    nh.delete("x-dlxai-relay");
    nh.delete("x-dlxai-client-ip");
    nh.delete("x-dlxai-via-relay");
    const s = String(secret || "");
    const cip = String(ip || "").trim();
    if (s.length >= 32 && sameStr(String(tag || ""), s) && (IPV4.test(cip) || (cip.includes(":") && IPV6.test(cip)))) {
        nh.set("cf-connecting-ip", cip);
        nh.set("x-forwarded-for", cip);
        nh.set("cf-ipcountry", "CN");
        nh.set("x-dlxai-via-relay", "1");
    }
    return new Request(req, { headers: nh });
}
