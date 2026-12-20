const M_TABLE = [null,
    [26, 10, [1, 16]], [44, 16, [1, 28]], [70, 26, [1, 44]], [100, 18, [2, 32]], [134, 24, [2, 43]],
    [172, 16, [4, 27]], [196, 18, [4, 31]], [242, 22, [2, 38], [2, 39]], [292, 22, [3, 36], [2, 37]], [346, 26, [4, 43], [1, 44]]];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const dataCapacity = (v) => M_TABLE[v].slice(2).reduce((n, [b, d]) => n + b * d, 0);
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100)
        x ^= 0x11d;
}
for (let i = 255; i < 512; i++)
    EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function rsGenerator(n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
        const next = new Array(g.length + 1).fill(0);
        for (let j = 0; j < g.length; j++) {
            next[j] ^= g[j];
            next[j + 1] ^= mul(g[j], EXP[i]);
        }
        g = next;
    }
    return g;
}
export function rsEncode(data, n) {
    const g = rsGenerator(n), r = new Array(n).fill(0);
    for (const d of data) {
        const f = d ^ r[0];
        r.shift();
        r.push(0);
        for (let i = 0; i < n; i++)
            r[i] ^= mul(g[i + 1], f);
    }
    return r;
}
function codewords(bytes, v) {
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--)
        bits.push((val >>> i) & 1); };
    put(0b0100, 4);
    put(bytes.length, v < 10 ? 8 : 16);
    for (const b of bytes)
        put(b, 8);
    const cap = dataCapacity(v) * 8;
    put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8)
        bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8)
        data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    for (let pad = 0xec; data.length < cap / 8; pad ^= 0xec ^ 0x11)
        data.push(pad);
    const [, ec, ...groups] = M_TABLE[v];
    const blocks = [];
    let k = 0;
    for (const [count, len] of groups)
        for (let i = 0; i < count; i++) {
            const d = data.slice(k, k + len);
            k += len;
            blocks.push({ d, e: rsEncode(d, ec) });
        }
    const out = [];
    const maxD = Math.max(...blocks.map((b) => b.d.length));
    for (let i = 0; i < maxD; i++)
        for (const b of blocks)
            if (i < b.d.length)
                out.push(b.d[i]);
    for (let i = 0; i < ec; i++)
        for (const b of blocks)
            out.push(b.e[i]);
    return out;
}
const bch = (val, poly, bitsOfPoly) => { let r = val << (bitsOfPoly - 1); for (let i = 31 - Math.clz32(r); i >= bitsOfPoly - 1; i--)
    if ((r >>> i) & 1)
        r ^= poly << (i - (bitsOfPoly - 1)); return (val << (bitsOfPoly - 1)) | r; };
const MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
function build(v, words, mask) {
    const n = v * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(false)), fixed = Array.from({ length: n }, () => new Array(n).fill(false));
    const set = (r, c, dark) => { m[r][c] = dark; fixed[r][c] = true; };
    const finder = (r0, c0) => { for (let r = -1; r <= 7; r++)
        for (let c = -1; c <= 7; c++) {
            const rr = r0 + r, cc = c0 + c;
            if (rr < 0 || cc < 0 || rr >= n || cc >= n)
                continue;
            const d = Math.max(Math.abs(r - 3), Math.abs(c - 3));
            set(rr, cc, d !== 2 && d !== 4);
        } };
    finder(0, 0);
    finder(0, n - 7);
    finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    const A = ALIGN[v], last = A.length - 1;
    for (let i = 0; i <= last; i++)
        for (let j = 0; j <= last; j++) {
            if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))
                continue;
            const r = A[i], c = A[j];
            for (let dr = -2; dr <= 2; dr++)
                for (let dc = -2; dc <= 2; dc++)
                    set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
    const fmt = bch((0b00 << 3) | mask, 0x537, 11) ^ 0x5412;
    const fb = (i) => ((fmt >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++)
        set(i, 8, fb(i));
    set(7, 8, fb(6));
    set(8, 8, fb(7));
    set(8, 7, fb(8));
    for (let i = 9; i < 15; i++)
        set(8, 14 - i, fb(i));
    for (let i = 0; i < 8; i++)
        set(8, n - 1 - i, fb(i));
    for (let i = 8; i < 15; i++)
        set(n - 15 + i, 8, fb(i));
    set(n - 8, 8, true);
    if (v >= 7) {
        const vi = bch(v, 0x1f25, 13);
        for (let i = 0; i < 18; i++) {
            const d = ((vi >>> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3);
            set(a, b, d);
            set(b, a, d);
        }
    }
    let bit = 0;
    const total = words.length * 8;
    for (let right = n - 1; right >= 1; right -= 2) {
        if (right === 6)
            right = 5;
        for (let vert = 0; vert < n; vert++)
            for (let j = 0; j < 2; j++) {
                const c = right - j, upward = ((right + 1) & 2) === 0, r = upward ? n - 1 - vert : vert;
                if (fixed[r][c])
                    continue;
                let dark = bit < total ? ((words[bit >>> 3] >>> (7 - (bit & 7))) & 1) === 1 : false;
                bit++;
                if (MASKS[mask](r, c))
                    dark = !dark;
                m[r][c] = dark;
            }
    }
    return m;
}
function penalty(m) {
    const n = m.length;
    let p = 0;
    for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < n; i++) {
            let run = 1;
            const at = (j) => (pass ? m[j][i] : m[i][j]);
            for (let j = 1; j <= n; j++) {
                if (j < n && at(j) === at(j - 1))
                    run++;
                else {
                    if (run >= 5)
                        p += run - 2;
                    run = 1;
                }
            }
            for (let j = 0; j + 10 < n; j++) {
                const s = Array.from({ length: 11 }, (_, k) => at(j + k));
                const core = s[0] && !s[1] && s[2] && s[3] && s[4] && !s[5] && s[6];
                if (core && !s[7] && !s[8] && !s[9] && !s[10])
                    p += 40;
                const core2 = s[4] && !s[5] && s[6] && s[7] && s[8] && !s[9] && s[10];
                if (core2 && !s[0] && !s[1] && !s[2] && !s[3])
                    p += 40;
            }
        }
    }
    for (let r = 0; r + 1 < n; r++)
        for (let c = 0; c + 1 < n; c++) {
            const x = m[r][c];
            if (x === m[r + 1][c] && x === m[r][c + 1] && x === m[r + 1][c + 1])
                p += 3;
        }
    let dark = 0;
    for (const row of m)
        for (const x of row)
            if (x)
                dark++;
    p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return p;
}
export function qrMatrix(text) {
    const bytes = [...Buffer.from(String(text), "utf8")];
    let v = 1;
    while (v <= 10 && dataCapacity(v) < bytes.length + (v < 10 ? 2 : 3))
        v++;
    if (v > 10)
        throw new Error("too long for a QR code here (max ~210 bytes)");
    const words = codewords(bytes, v);
    let best = null, bestP = Infinity;
    for (let mask = 0; mask < 8; mask++) {
        const m = build(v, words, mask), p = penalty(m);
        if (p < bestP) {
            best = m;
            bestP = p;
        }
    }
    return best;
}
export function qrSvg(text, { scale = 6, quiet = 4, dark = "#000", light = "#fff" } = {}) {
    const m = qrMatrix(text), n = m.length, size = (n + quiet * 2) * scale;
    let d = "";
    for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
            if (m[r][c])
                d += `M${(c + quiet) * scale} ${(r + quiet) * scale}h${scale}v${scale}h-${scale}z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}
export function qrTerminal(text, { quiet = 2 } = {}) {
    const m = qrMatrix(text), n = m.length, lightAt = (r, c) => r < 0 || c < 0 || r >= n || c >= n || !m[r][c];
    const lines = [];
    for (let r = -quiet; r < n + quiet; r += 2) {
        let s = "";
        for (let c = -quiet; c < n + quiet; c++) {
            const top = lightAt(r, c), bot = lightAt(r + 1, c);
            s += top && bot ? "█" : top ? "▀" : bot ? "▄" : " ";
        }
        lines.push(s);
    }
    return lines;
}
