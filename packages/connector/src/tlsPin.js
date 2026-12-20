import tls from "node:tls";
import net, { isIP } from "node:net";
import { X509Certificate } from "node:crypto";
import { writeFileSync, readFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
export function pinAllowed(url) {
    let u;
    try {
        u = new URL(url);
    }
    catch {
        return false;
    }
    if (u.protocol !== "https:")
        return false;
    const h = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return isIP(h) > 0 || h === "localhost" || /\.(local|lan|internal|home\.arpa)$/.test(h) || !h.includes(".");
}
export function fetchServerCert(url, { timeoutMs = 10000 } = {}) {
    const u = new URL(url), host = u.hostname.replace(/^\[|\]$/g, ""), port = Number(u.port) || 443;
    return new Promise((resolve, reject) => {
        const s = tls.connect({ host, port, servername: isIP(host) ? undefined : host, rejectUnauthorized: false }, () => {
            const c = s.getPeerX509Certificate?.();
            s.end();
            if (!c)
                return reject(new Error("the server didn't show a certificate"));
            resolve({ pem: c.toString(), fp: c.fingerprint256 });
        });
        s.setTimeout(timeoutMs, () => { s.destroy(); reject(new Error(`no answer from ${host}:${port}`)); });
        s.on("error", reject);
    });
}
const SYM = Symbol.for("undici.globalDispatcher.1");
export async function installPin({ host, pem, fp }) {
    try {
        if (!globalThis[SYM])
            await fetch("http://127.0.0.1:9/", { signal: AbortSignal.timeout(1500) }).catch(() => { });
        const Agent = globalThis[SYM]?.constructor;
        if (typeof Agent !== "function" || new X509Certificate(pem).fingerprint256 !== fp)
            return false;
        const pinned = String(host).replace(/^\[|\]$/g, "").toLowerCase();
        globalThis[SYM] = new Agent({ connect: pinConnector({ pinned, pem, fp }) });
        return true;
    }
    catch {
        return false;
    }
}
export const CONNECT_TIMEOUT_MS = 10000;
export function pinConnector({ pinned, pem, fp, timeoutMs = CONNECT_TIMEOUT_MS }) {
    const CONNECT_TIMEOUT_MS = timeoutMs;
    return (o, cb) => {
        const h = String(o.hostname || "").replace(/^\[|\]$/g, ""), port = Number(o.port) || (o.protocol === "https:" ? 443 : 80);
        let done = false, timer = null;
        const fin = (e, s) => { if (!done) {
            done = true;
            clearTimeout(timer);
            cb(e, e ? undefined : s);
        } };
        const guard = (s) => { timer = setTimeout(() => { s.destroy(); fin(Object.assign(new Error(`connect timeout ${h}:${port}`), { code: "UND_ERR_CONNECT_TIMEOUT" })); }, CONNECT_TIMEOUT_MS); return s; };
        if (o.protocol !== "https:") {
            const s = guard(net.connect({ host: h, port }));
            s.once("connect", () => fin(null, s));
            s.once("error", (e) => fin(e));
            return;
        }
        const here = h.toLowerCase() === pinned;
        const s = guard(tls.connect({ host: h, port, servername: o.servername || (isIP(h) ? undefined : h), ALPNProtocols: ["http/1.1"], ...(here ? { rejectUnauthorized: false } : {}) }));
        s.once("secureConnect", () => {
            if (here && s.getPeerX509Certificate?.()?.fingerprint256 !== fp) {
                s.destroy();
                return fin(Object.assign(new Error(`certificate of ${pinned} changed (pinned ${String(fp).slice(0, 23)}…) — if you replaced it on purpose: aisupers-connector config insecure off, then pair --insecure again`), { code: "ERR_TLS_PIN_MISMATCH" }));
            }
            fin(null, s);
        });
        s.once("error", (e) => fin(e));
    };
}
export function childTrustFile(dir, { pem } = {}, env = process.env) {
    try {
        const x = new X509Certificate(pem);
        if (x.ca !== false || !x.raw.includes(Buffer.from([0x06, 0x03, 0x55, 0x1d, 0x13])))
            return null;
        let prev = "";
        if (env.NODE_EXTRA_CA_CERTS) {
            try {
                prev = readFileSync(env.NODE_EXTRA_CA_CERTS, "utf8").trim() + "\n";
            }
            catch { }
        }
        const f = join(dir, "tls-pin.pem");
        if (env.NODE_EXTRA_CA_CERTS === f)
            prev = "";
        writeFileSync(f, prev + String(pem).trim() + "\n", { mode: 0o600 });
        try {
            chmodSync(f, 0o600);
        }
        catch { }
        return f;
    }
    catch {
        return null;
    }
}
