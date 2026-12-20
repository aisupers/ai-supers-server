import * as P from "./boardPlugins";
export const PLUGIN_ZIP_MAX = 2 * 1024 * 1024;
const ONE_MAX = 2 * 1024 * 1024;
const RATIO_MAX = 100;
export type ZipOut = {
    ok: true;
    manifest: unknown;
    files: Array<{
        path: string;
        b64: string;
    }>;
} | {
    ok: false;
    error: string;
};
const u16 = (d: DataView, o: number) => d.getUint16(o, true);
const u32 = (d: DataView, o: number) => d.getUint32(o, true);
async function inflateRaw(src: Uint8Array, limit: number): Promise<Uint8Array | null> {
    const ds = new DecompressionStream("deflate-raw");
    const w = ds.writable.getWriter();
    w.write(src as Uint8Array<ArrayBuffer>).catch(() => { });
    w.close().catch(() => { });
    const r = ds.readable.getReader();
    const parts: Uint8Array[] = [];
    let n = 0;
    for (;;) {
        let x: ReadableStreamReadResult<Uint8Array>;
        try {
            x = await r.read();
        }
        catch {
            return null;
        }
        if (x.done)
            break;
        n += x.value.length;
        if (n > limit) {
            r.cancel().catch(() => { });
            return null;
        }
        parts.push(x.value);
    }
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) {
        out.set(p, o);
        o += p.length;
    }
    return out;
}
function b64(u: Uint8Array): string { let s = ""; for (let i = 0; i < u.length; i += 0x8000)
    s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }
export async function unzipPlugin(zip: Uint8Array): Promise<ZipOut> {
    const bad = (error: string): ZipOut => ({ ok: false, error });
    if (zip.length > PLUGIN_ZIP_MAX)
        return bad("插件包（zip）最大 2MB");
    if (zip.length < 22)
        return bad("不是 zip 文件");
    const d = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    let eocd = -1;
    for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 65535); i--)
        if (u32(d, i) === 0x06054b50) {
            eocd = i;
            break;
        }
    if (eocd < 0)
        return bad("不是 zip 文件");
    if (u16(d, eocd + 4) !== 0 || u16(d, eocd + 6) !== 0)
        return bad("不收分卷的 zip");
    const count = u16(d, eocd + 10), cdSize = u32(d, eocd + 12), cdOff = u32(d, eocd + 16);
    if (count === 0xffff || cdOff === 0xffffffff)
        return bad("不收 zip64，请用普通 zip 打包");
    if (count > P.PLUGIN_MAX_FILES + 20)
        return bad(`文件太多（最多 ${P.PLUGIN_MAX_FILES} 个）`);
    if (cdOff + cdSize > eocd)
        return bad("zip 文件坏了");
    const ents: Array<{
        name: string;
        method: number;
        csize: number;
        usize: number;
        local: number;
        flags: number;
    }> = [];
    let p = cdOff;
    for (let k = 0; k < count; k++) {
        if (p + 46 > eocd || u32(d, p) !== 0x02014b50)
            return bad("zip 文件坏了");
        const flags = u16(d, p + 8), method = u16(d, p + 10), csize = u32(d, p + 20), usize = u32(d, p + 24);
        const nl = u16(d, p + 28), xl = u16(d, p + 30), cl = u16(d, p + 32), local = u32(d, p + 42);
        const name = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + nl));
        ents.push({ name, method, csize, usize, local, flags });
        p += 46 + nl + xl + cl;
    }
    const files = ents.filter((e) => !e.name.endsWith("/") && !/(^|\/)(__MACOSX|\.DS_Store)(\/|$)/.test(e.name));
    const tops = new Set(files.map((e) => (e.name.includes("/") ? e.name.split("/")[0] : "")));
    const strip = tops.size === 1 && !tops.has("") ? [...tops][0] + "/" : "";
    let total = 0, manifest: unknown = null;
    const out: Array<{
        path: string;
        b64: string;
    }> = [];
    for (const e of files) {
        if (e.flags & 1)
            return bad("不收加密的 zip");
        if (e.method !== 0 && e.method !== 8)
            return bad(`${e.name}：只收普通压缩（deflate）`);
        if (e.usize > ONE_MAX)
            return bad(`${e.name} 超过 2MB`);
        if (e.method === 8 && e.csize > 0 && e.usize / e.csize > RATIO_MAX)
            return bad(`${e.name} 压缩比异常，拒收`);
        total += e.usize;
        if (total > P.PLUGIN_MAX_BYTES)
            return bad("解压后超过 5MB");
        const lp = e.local;
        if (lp + 30 > zip.length || u32(d, lp) !== 0x04034b50)
            return bad("zip 文件坏了");
        const start = lp + 30 + u16(d, lp + 26) + u16(d, lp + 28);
        if (start + e.csize > zip.length)
            return bad("zip 文件坏了");
        const raw = zip.subarray(start, start + e.csize);
        const bytes = e.method === 0 ? raw : await inflateRaw(raw, e.usize);
        if (!bytes || bytes.length !== e.usize)
            return bad(`${e.name} 解压失败`);
        const path = e.name.slice(strip.length);
        if (path === "plugin.json") {
            try {
                manifest = JSON.parse(new TextDecoder().decode(bytes));
            }
            catch {
                return bad("plugin.json 不是合法 JSON");
            }
            continue;
        }
        out.push({ path, b64: b64(bytes) });
    }
    if (manifest == null)
        return bad("zip 里没有 plugin.json（放在最外层，或者整个文件夹打包）");
    return { ok: true, manifest, files: out };
}
