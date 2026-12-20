import { createHash, createHmac } from "node:crypto";
import https from "node:https";
import { createReadStream, createWriteStream, statSync } from "node:fs";
import { pipeline } from "node:stream/promises";
const sha256hex = (b) => createHash("sha256").update(b).digest("hex");
const hmac = (k, s) => createHmac("sha256", k).update(s).digest();
export const EMPTY_SHA = sha256hex("");
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const encPath = (p) => p.split("/").map(enc).join("/");
export function sigv4({ method, host, path, query = {}, headers = {}, payloadHash = EMPTY_SHA, accessKey, secretKey, region, service = "s3", now = new Date() }) {
    const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const date = amzDate.slice(0, 8);
    const h = {};
    for (const [k, v] of Object.entries(headers))
        h[k.toLowerCase()] = String(v);
    Object.assign(h, { host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate });
    const names = Object.keys(h).sort();
    const canonHeaders = names.map((n) => `${n}:${h[n].trim().replace(/\s+/g, " ")}\n`).join("");
    const signed = names.join(";");
    const cq = Object.keys(query).sort().map((k) => `${enc(k)}=${enc(String(query[k]))}`).join("&");
    const creq = [method, path, cq, canonHeaders, signed, payloadHash].join("\n");
    const scope = `${date}/${region}/${service}/aws4_request`;
    const sts = ["AWS4-HMAC-SHA256", amzDate, scope, sha256hex(creq)].join("\n");
    const kSign = hmac(hmac(hmac(hmac("AWS4" + secretKey, date), region), service), "aws4_request");
    return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signed}, Signature=${hmac(kSign, sts).toString("hex")}` };
}
export function s3FromEnv(env = process.env, { request = https.request, now = () => new Date() } = {}) {
    const endpoint = String(env.BACKUP_S3_ENDPOINT || "").trim().replace(/\/+$/, "");
    const bucket = String(env.BACKUP_S3_BUCKET || "").trim(), accessKey = String(env.BACKUP_S3_KEY || "").trim(), secretKey = String(env.BACKUP_S3_SECRET || "").trim();
    if (!endpoint || !bucket || !accessKey || !secretKey)
        return null;
    let u;
    try {
        u = new URL(endpoint);
    }
    catch {
        return null;
    }
    if (u.protocol !== "https:")
        return null;
    if (!/^[a-z0-9][a-z0-9.-]{1,62}$/.test(bucket))
        return null;
    const region = String(env.BACKUP_S3_REGION || "auto").trim() || "auto";
    const prefix = String(env.BACKUP_S3_PREFIX ?? "aisupers/").replace(/^\/+/, "");
    const host = u.host;
    function req(method, key, { query = {}, payloadHash = EMPTY_SHA, headers = {}, body = null } = {}) {
        const path = `/${enc(bucket)}${key == null ? "" : "/" + encPath(prefix + key)}`;
        const h = sigv4({ method, host, path, query, headers, payloadHash, accessKey, secretKey, region, now: now() });
        const qs = Object.keys(query).sort().map((k) => `${enc(k)}=${enc(String(query[k]))}`).join("&");
        return new Promise((res, rej) => {
            const r = request({ method, host: u.hostname, port: u.port || 443, path: path + (qs ? "?" + qs : ""), headers: h, timeout: 10 * 60000 }, (resp) => res(resp));
            r.on("timeout", () => r.destroy(new Error("cloud storage timeout")));
            r.on("error", rej);
            if (body)
                body.on("error", (e) => r.destroy(e)).pipe(r);
            else
                r.end();
        });
    }
    const text = (resp) => new Promise((res) => { let s = ""; resp.setEncoding("utf8"); resp.on("data", (d) => { s += d; }); resp.on("end", () => res(s)); });
    const fail = async (resp, what) => { const t = await text(resp); const code = /<Code>([^<]+)<\/Code>/.exec(t)?.[1] || ""; return new Error(`${what}: ${resp.statusCode} ${code}`.trim()); };
    return {
        where: `${host}/${bucket}/${prefix}`,
        async put(name, file) {
            const hash = createHash("sha256");
            await pipeline(createReadStream(file), async function* (src) { for await (const c of src)
                hash.update(c); });
            const size = statSync(file).size;
            const resp = await req("PUT", name, { payloadHash: hash.digest("hex"), headers: { "content-length": size, "content-type": "application/gzip" }, body: createReadStream(file) });
            if (resp.statusCode >= 300)
                throw await fail(resp, "upload");
            resp.resume();
        },
        async list() {
            const resp = await req("GET", null, { query: { "list-type": "2", prefix } });
            if (resp.statusCode >= 300)
                throw await fail(resp, "list");
            return parseList(await text(resp), prefix);
        },
        async getStream(name) {
            const resp = await req("GET", name);
            if (resp.statusCode === 404) {
                resp.resume();
                return null;
            }
            if (resp.statusCode >= 300)
                throw await fail(resp, "download");
            return { stream: resp, size: Number(resp.headers["content-length"]) || null };
        },
        async get(name, toFile) {
            const o = await this.getStream(name);
            if (!o)
                throw new Error("download: not found in your cloud storage");
            await pipeline(o.stream, createWriteStream(toFile, { mode: 0o600 }));
        },
        async del(name) {
            const resp = await req("DELETE", name);
            resp.resume();
            if (resp.statusCode >= 300 && resp.statusCode !== 404)
                throw new Error(`delete: ${resp.statusCode}`);
        },
    };
}
const unxml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
export function parseList(xml, prefix = "") {
    const out = [];
    for (const m of String(xml).matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
        const key = unxml(/<Key>([\s\S]*?)<\/Key>/.exec(m[1])?.[1] || "");
        if (!key.startsWith(prefix))
            continue;
        const name = key.slice(prefix.length);
        if (!name || name.includes("/"))
            continue;
        out.push({ name, size: Number(/<Size>(\d+)<\/Size>/.exec(m[1])?.[1]) || 0 });
    }
    return out;
}
