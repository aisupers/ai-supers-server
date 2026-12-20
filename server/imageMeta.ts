const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const PNG_KEEP = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "pHYs", "bKGD"]);
const PNG_LEN_OK: Record<string, (n: number) => boolean> = {
    IHDR: (n) => n === 13, IEND: (n) => n === 0, PLTE: (n) => n > 0 && n <= 768 && n % 3 === 0,
    tRNS: (n) => n <= 256, gAMA: (n) => n === 4, cHRM: (n) => n === 32, sRGB: (n) => n === 1, sBIT: (n) => n >= 1 && n <= 4, pHYs: (n) => n === 9, bKGD: (n) => n === 1 || n === 2 || n === 6,
};
const PNG_CRITICAL = new Set(["IHDR", "PLTE", "IEND"]);
const JPEG_KEEP = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf, 0xc4, 0xdb, 0xdd, 0xda]);
function concat(parts: Uint8Array[]): Uint8Array {
    const n = parts.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) {
        out.set(p, o);
        o += p.length;
    }
    return out;
}
export function stripPngMeta(u8: Uint8Array): Uint8Array | null {
    if (u8.length < 8 || !PNG_SIG.every((v, i) => u8[i] === v))
        return null;
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const parts: Uint8Array[] = [u8.subarray(0, 8)];
    let i = 8, sawIhdr = false;
    while (i + 12 <= u8.length) {
        const len = dv.getUint32(i);
        const type = String.fromCharCode(u8[i + 4], u8[i + 5], u8[i + 6], u8[i + 7]);
        const end = i + 12 + len;
        if (len > 0x7fffffff || end > u8.length)
            return null;
        if (i === 8 && type !== "IHDR")
            return null;
        if (type === "IHDR")
            sawIhdr = true;
        const lenOk = PNG_LEN_OK[type] ? PNG_LEN_OK[type](len) : true;
        if (!lenOk && PNG_CRITICAL.has(type))
            return null;
        if (PNG_KEEP.has(type) && lenOk)
            parts.push(u8.subarray(i, end));
        i = end;
        if (type === "IEND")
            return sawIhdr ? concat(parts) : null;
    }
    return null;
}
export function stripJpegMeta(u8: Uint8Array): Uint8Array | null {
    if (u8.length < 4 || u8[0] !== 0xff || u8[1] !== 0xd8)
        return null;
    const parts: Uint8Array[] = [u8.subarray(0, 2)];
    let i = 2;
    const seg = (at: number) => (at + 3 < u8.length ? (u8[at + 2] << 8) | u8[at + 3] : -1);
    while (i + 1 < u8.length) {
        if (u8[i] !== 0xff)
            return null;
        const m = u8[i + 1];
        if (m === 0xff) {
            i++;
            continue;
        }
        if (m === 0xd9) {
            parts.push(u8.subarray(i, i + 2));
            return concat(parts);
        }
        if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) {
            parts.push(u8.subarray(i, i + 2));
            i += 2;
            continue;
        }
        const len = seg(i);
        if (len < 2 || i + 2 + len > u8.length)
            return null;
        const end = i + 2 + len;
        const body = u8.subarray(i + 4, end);
        const keep = m === 0xe0 ? len === 16 && String.fromCharCode(...body.subarray(0, 5)) === "JFIF\0" :
            m === 0xee ? len === 14 && String.fromCharCode(...body.subarray(0, 5)) === "Adobe" :
                JPEG_KEEP.has(m);
        if (keep)
            parts.push(u8.subarray(i, end));
        i = end;
        if (m === 0xda) {
            let j = i;
            while (j + 1 < u8.length && !(u8[j] === 0xff && u8[j + 1] !== 0x00 && !(u8[j + 1] >= 0xd0 && u8[j + 1] <= 0xd7)))
                j++;
            if (j + 1 >= u8.length)
                return null;
            parts.push(u8.subarray(i, j));
            i = j;
        }
    }
    return null;
}
export function stripImageMeta(u8: Uint8Array): Uint8Array | null {
    if (u8.length >= 8 && PNG_SIG.every((v, i) => u8[i] === v))
        return stripPngMeta(u8);
    if (u8.length >= 2 && u8[0] === 0xff && u8[1] === 0xd8)
        return stripJpegMeta(u8);
    return null;
}
