export const VERSION = "0.1.15";
export function normBase(base) {
    const u = new URL(base);
    if (u.protocol !== "https:" && u.protocol !== "http:")
        throw new Error("platform address must start with https:// (or http:// on the same machine)");
    return u.origin + u.pathname.replace(/\/+$/, "");
}
async function call(fetchImpl, url, { method = "GET", headers = {}, body, raw, type } = {}) {
    const h = { ...headers };
    let b;
    if (body !== undefined) {
        h["content-type"] = "application/json";
        b = JSON.stringify(body);
    }
    else if (raw !== undefined) {
        h["content-type"] = type || "application/octet-stream";
        b = raw;
    }
    let r;
    try {
        r = await fetchImpl(url, { method, headers: h, body: b, signal: AbortSignal.timeout(20000) });
    }
    catch (e) {
        const tlsCode = String(e?.cause?.code || "");
        if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS/.test(tlsCode) || /certificate/i.test(String(e?.cause?.message || "")))
            throw Object.assign(new Error(`the server's certificate isn't trusted (${tlsCode || e?.cause?.message}) — for your own server on an IP / LAN name: aisupers-connector pair --insecure (you check its fingerprint first)`), { status: 0, code: "tls" });
        throw Object.assign(new Error(`can't reach the platform: ${e?.message || e}`), { status: 0 });
    }
    let j = null;
    try {
        j = await r.json();
    }
    catch { }
    if (r.ok)
        return j ?? {};
    if (r.status === 409)
        return { ok: true, dup: true };
    const code = j?.error || `http_${r.status}`;
    const err = new Error(`${method} ${new URL(url).pathname} → ${r.status} ${code}`);
    err.status = r.status;
    err.code = code;
    err.body = j;
    if (r.status === 401)
        err.revoked = true;
    if (r.status === 429)
        err.retryAfterMs = Math.max(1, Number(r.headers.get("retry-after")) || 30) * 1000;
    throw err;
}
export function streamUrlFrom(base, url) {
    const u = String(url || "");
    if (/^wss?:\/\//.test(u))
        return u;
    if (!u.startsWith("/"))
        throw Object.assign(new Error("stream-ticket gave no url"), { status: 502 });
    const b = new URL(base);
    return `${b.protocol === "https:" ? "wss:" : "ws:"}//${b.host}${u}`;
}
export function makeApi({ base, deviceKey, fetchImpl = globalThis.fetch }) {
    const B = normBase(base);
    const auth = { Authorization: `Device ${deviceKey}` };
    return {
        base: B,
        setKey(k) { auth.Authorization = `Device ${k}`; },
        me: () => call(fetchImpl, `${B}/api/board/computers/me`, { headers: auth }),
        unpair: () => call(fetchImpl, `${B}/api/board/computers/unpair`, { method: "POST", headers: auth, body: {} }),
        streamUrl: async () => {
            const j = await call(fetchImpl, `${B}/api/board/computers/stream-ticket`, { method: "POST", headers: auth, body: {} });
            return streamUrlFrom(B, j?.url);
        },
        ack: (ai, id) => call(fetchImpl, `${B}/api/board/computers/ack`, { method: "POST", headers: auth, body: { ai, id } }),
        run: (body) => call(fetchImpl, `${B}/api/board/computers/run`, { method: "POST", headers: auth, body }),
        status: (body) => call(fetchImpl, `${B}/api/board/computers/status`, { method: "POST", headers: auth, body }),
        diag: (bytes, req) => call(fetchImpl, `${B}/api/board/computers/diag${req != null ? `?req=${encodeURIComponent(String(req))}` : ""}`, { method: "POST", headers: auth, raw: bytes, type: "application/gzip" }),
        rexec: (body) => call(fetchImpl, `${B}/api/board/computers/rexec`, { method: "POST", headers: auth, body }),
        aiMoveUpload: (id, bytes) => call(fetchImpl, `${B}/api/board/computers/ai-move/${Number(id)}/upload`, { method: "POST", headers: auth, raw: bytes, type: "application/gzip" }),
        aiMoveDone: (id) => call(fetchImpl, `${B}/api/board/computers/ai-move/${Number(id)}/done`, { method: "POST", headers: auth, body: {} }),
        aiMoveGet: async (id) => {
            const r = await fetchImpl(`${B}/api/board/computers/ai-move/${Number(id)}/download`, { headers: auth, signal: AbortSignal.timeout(5 * 60000) });
            if (!r.ok)
                throw Object.assign(new Error(`move bundle → ${r.status}`), { status: r.status });
            return Buffer.from(await r.arrayBuffer());
        },
        aiKeyAck: (id) => call(fetchImpl, `${B}/api/board/computers/ai-key-ack`, { method: "POST", headers: auth, body: { id } }),
        tools: (body) => call(fetchImpl, `${B}/api/board/computers/tools`, { method: "POST", headers: auth, body }),
    };
}
export async function pairStart({ base, name, os, arch, ws, linked = 0, fetchImpl = globalThis.fetch }) {
    const B = normBase(base);
    const body = { device_name: String(name || "").slice(0, 60), os, arch, ver: VERSION };
    if (ws)
        body.ws = Number(ws);
    const n = Math.max(0, Math.min(50, Math.floor(Number(linked) || 0)));
    if (n > 0)
        body.linked = n;
    return call(fetchImpl, `${B}/api/board/computers/pair/start`, { method: "POST", body });
}
export async function pairPoll({ base, deviceCode, interval = 5, expiresIn = 300, fetchImpl = globalThis.fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now }) {
    const B = normBase(base);
    const until = now() + expiresIn * 1000;
    let wait = Math.max(1, interval) * 1000;
    while (now() < until) {
        await sleep(wait);
        try {
            return await call(fetchImpl, `${B}/api/board/computers/pair/poll`, { method: "POST", body: { device_code: deviceCode } });
        }
        catch (e) {
            if (e.code === "authorization_pending")
                continue;
            if (e.code === "slow_down") {
                wait += 5000;
                continue;
            }
            if (e.code === "access_denied")
                throw Object.assign(new Error("the owner declined this computer"), { code: e.code });
            if (e.code === "expired_token")
                break;
            if (!e.status || e.status >= 500)
                continue;
            throw e;
        }
    }
    throw Object.assign(new Error("the code expired — run pairing again"), { code: "expired_token" });
}
export function publicPairLink(link, pub) {
    if (!link || !pub)
        return link;
    try {
        const p = new URL(pub), u = new URL(link);
        return p.protocol === "https:" ? p.origin + u.pathname + u.search + u.hash : link;
    }
    catch {
        return link;
    }
}
