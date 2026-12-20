import { createHash, createHmac, createDecipheriv, timingSafeEqual } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { readdirSync, lstatSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, normalize, sep, dirname } from "node:path";
export const FILE_MAX = 5 * 1048576;
export const PACK_MAX = 50 * 1048576;
const SKIP_DIRS = new Set([".git", "node_modules", ".cache", "__pycache__", ".venv", "venv", "dist", "build", ".codex"]);
export const isSecretName = (n) => /^\.boardkey$|^\.mcp\.json$|^settings\.local\.json$|^auth\.json$|^\.netrc$|^_netrc$|^\.npmrc$|^\.pypirc$|^\.git-credentials$|^\.dockercfg$|\.(key|pem|p12|pfx|kdbx|keychain)$|^\.env(\..*)?$|^id_(rsa|ed25519|ecdsa)|credential|secret|token/i.test(n);
export function packAiFolder(folder) {
    const files = [], skipped = [];
    let total = 0;
    const walk = (abs, rel) => {
        let names = [];
        try {
            names = readdirSync(abs);
        }
        catch {
            return;
        }
        for (const n of names.sort()) {
            const a = join(abs, n), r = rel ? `${rel}/${n}` : n;
            let st;
            try {
                st = lstatSync(a);
            }
            catch {
                continue;
            }
            if (st.isSymbolicLink()) {
                skipped.push(r);
                continue;
            }
            if (st.isDirectory()) {
                if (SKIP_DIRS.has(n))
                    skipped.push(r + "/");
                else
                    walk(a, r);
                continue;
            }
            if (!st.isFile())
                continue;
            if (isSecretName(n) || st.size > FILE_MAX || total + st.size > PACK_MAX) {
                skipped.push(r);
                continue;
            }
            total += st.size;
            files.push({ p: r, b: readFileSync(a).toString("base64"), x: !!(st.mode & 0o100) });
        }
    };
    walk(folder, "");
    return { gz: gzipSync(Buffer.from(JSON.stringify({ v: 1, files }))), count: files.length, skipped };
}
export function unpackAiFolder(folder, gz) {
    const j = JSON.parse(gunzipSync(gz, { maxOutputLength: PACK_MAX * 2 }).toString("utf8"));
    if (j?.v !== 1 || !Array.isArray(j.files))
        throw new Error("not a move bundle");
    let wrote = 0;
    for (const f of j.files) {
        const n = normalize(String(f?.p || "")).replace(/^[/\\]+/, "");
        const parts = n.split(/[/\\]/);
        if (!n || parts.includes("..") || /^[A-Za-z]:/.test(n) || isSecretName(parts[parts.length - 1]))
            continue;
        const dest = join(folder, n);
        if (!dest.startsWith(join(folder, sep)) && dest !== folder)
            continue;
        mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
        writeFileSync(dest, Buffer.from(String(f.b || ""), "base64"), { mode: f.x ? 0o700 : 0o600 });
        wrote++;
    }
    return wrote;
}
export function openAiKey(deviceKey, f, seen = new Set(), now = Date.now()) {
    try {
        if (!f || typeof f.id !== "string" || !/^[0-9a-f]{32}$/.test(f.id) || seen.has(f.id) || !(Number(f.exp) > now))
            return null;
        const keyHash = createHash("sha256").update(String(deviceKey || "")).digest("hex");
        const want = createHmac("sha256", keyHash).update(`ai_key|${f.device}|${f.ai}|${f.id}|${f.exp}|${f.iv}|${f.ct}`).digest();
        const got = Buffer.from(String(f.sig || ""), "hex");
        if (got.length !== want.length || !timingSafeEqual(got, want))
            return null;
        const aes = createHash("sha256").update(`${keyHash}|ai_key`).digest();
        const ct = Buffer.from(String(f.ct), "base64"), iv = Buffer.from(String(f.iv), "base64");
        const d = createDecipheriv("aes-256-gcm", aes, iv);
        d.setAAD(Buffer.from(`${f.device}|${f.ai}|${f.id}|${f.exp}`));
        d.setAuthTag(ct.subarray(ct.length - 16));
        const key = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]).toString("utf8");
        if (!/^(ws\d{1,9}_)?bk_[0-9a-f]{48}$/.test(key))
            return null;
        seen.add(f.id);
        return key;
    }
    catch {
        return null;
    }
}
