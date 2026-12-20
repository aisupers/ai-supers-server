export type Mp4Check = {
    moovAtEnd: boolean;
    audioRates: number[];
};
type Reader = (offset: number, length: number) => Promise<Uint8Array | null>;
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const typ = (b: Uint8Array, i: number) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
function boxes(b: Uint8Array, start: number, end: number): Array<[
    string,
    number,
    number
]> {
    const out: Array<[
        string,
        number,
        number
    ]> = [];
    let i = start;
    while (i + 8 <= end) {
        let sz = u32(b, i), hdr = 8;
        if (sz === 1 && i + 16 <= end) {
            sz = u32(b, i + 8) * 4294967296 + u32(b, i + 12);
            hdr = 16;
        }
        else if (sz === 0)
            sz = end - i;
        if (sz < hdr || i + sz > end)
            break;
        out.push([typ(b, i + 4), i + hdr, i + sz]);
        i += sz;
    }
    return out;
}
export function audioRatesFromMoov(m: Uint8Array): number[] {
    const rates: number[] = [];
    for (const [t, s, e] of boxes(m, 0, m.length)) {
        if (t !== "trak")
            continue;
        const mdia = boxes(m, s, e).find((x) => x[0] === "mdia");
        if (!mdia)
            continue;
        const kids = boxes(m, mdia[1], mdia[2]);
        const hdlr = kids.find((x) => x[0] === "hdlr"), mdhd = kids.find((x) => x[0] === "mdhd");
        if (!hdlr || !mdhd || typ(m, hdlr[1] + 8) !== "soun")
            continue;
        const v = m[mdhd[1]];
        rates.push(u32(m, mdhd[1] + (v === 1 ? 20 : 12)));
    }
    return rates;
}
export async function mp4Check(read: Reader, size: number): Promise<Mp4Check | null> {
    let off = 0, seenMdat = false, moov: [
        number,
        number
    ] | null = null, moovAtEnd = false;
    for (let n = 0; off + 8 <= size && n < 64; n++) {
        const h = await read(off, Math.min(16, size - off));
        if (!h || h.length < 8)
            return null;
        let sz = u32(h, 0), hdr = 8;
        if (sz === 1 && h.length >= 16) {
            sz = u32(h, 8) * 4294967296 + u32(h, 12);
            hdr = 16;
        }
        else if (sz === 0)
            sz = size - off;
        const t = typ(h, 4);
        if (n === 0 && t !== "ftyp")
            return null;
        if (sz < hdr)
            return null;
        if (t === "mdat")
            seenMdat = true;
        if (t === "moov") {
            moov = [off + hdr, sz - hdr];
            moovAtEnd = seenMdat;
            break;
        }
        off += sz;
    }
    if (!moov)
        return null;
    const m = moov[1] <= 4 * 1024 * 1024 ? await read(moov[0], moov[1]) : null;
    return { moovAtEnd, audioRates: m ? audioRatesFromMoov(m) : [] };
}
export function mp4Warn(r: Mp4Check | null): string {
    if (!r)
        return "";
    const hi = r.audioRates.filter((x) => x > 48000);
    const p: string[] = [];
    if (hi.length)
        p.push(`音频采样率 ${Math.round(hi[0] / 1000)} kHz，iPhone 可能放不出来`);
    if (r.moovAtEnd)
        p.push("没做 faststart，手机起播慢");
    return p.length ? `⚠️ 这条视频${p.join("、")}。请重新导出：ffmpeg -i 原文件 -c:v copy -c:a aac -ar 48000 -movflags +faststart 新文件.mp4，再交下一版` : "";
}
export async function mp4CheckR2(bucket: R2Bucket, key: string, size: number): Promise<Mp4Check | null> {
    try {
        return await mp4Check(async (offset, length) => {
            const o = await bucket.get(key, { range: { offset, length } });
            return o ? new Uint8Array(await o.arrayBuffer()) : null;
        }, size);
    }
    catch {
        return null;
    }
}
