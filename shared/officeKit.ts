import { OFFICE_KIT_FN } from "./officeKitJs.gen";
export function officeKit(): any {
    const LIM: any = { maxIn: 20 * 1024 * 1024, maxEntries: 4000, maxTotal: 100 * 1024 * 1024, maxPart: 40 * 1024 * 1024 };
    const dec = new TextDecoder("utf-8");
    const enc = new TextEncoder();
    function fail(code: string, info?: any): any { const e: any = new Error(code); e.code = code; if (info != null)
        e.info = info; return e; }
    function u16(b: any, o: number) { return b[o] | (b[o + 1] << 8); }
    function u32(b: any, o: number) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
    function w16(b: any, o: number, v: number) { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; }
    function w32(b: any, o: number, v: number) { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; b[o + 2] = (v >>> 16) & 255; b[o + 3] = (v >>> 24) & 255; }
    let CRC: any = null;
    function crc32(u: any) {
        if (!CRC) {
            CRC = new Uint32Array(256);
            for (let n = 0; n < 256; n++) {
                let c = n;
                for (let k = 0; k < 8; k++)
                    c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
                CRC[n] = c >>> 0;
            }
        }
        let x = 0xFFFFFFFF;
        for (let i = 0; i < u.length; i++)
            x = CRC[(x ^ u[i]) & 255] ^ (x >>> 8);
        return (x ^ 0xFFFFFFFF) >>> 0;
    }
    function cat(list: any[]) { let n = 0; for (const a of list)
        n += a.length; const out = new Uint8Array(n); let o = 0; for (const a of list) {
        out.set(a, o);
        o += a.length;
    } return out; }
    function unzip(u8: any) {
        if (!(u8 instanceof Uint8Array))
            u8 = new Uint8Array(u8);
        if (u8.length > LIM.maxIn)
            throw fail("size");
        if (u8.length < 22 || u8[0] !== 0x50 || u8[1] !== 0x4B)
            throw fail("zip");
        let eo = -1;
        for (let i = u8.length - 22, min = Math.max(0, u8.length - 65557); i >= min; i--)
            if (u8[i] === 0x50 && u8[i + 1] === 0x4B && u8[i + 2] === 5 && u8[i + 3] === 6) {
                eo = i;
                break;
            }
        if (eo < 0)
            throw fail("zip");
        const n = u16(u8, eo + 10), cdSize = u32(u8, eo + 12), cdOff = u32(u8, eo + 16);
        if (n === 0xFFFF || cdOff === 0xFFFFFFFF || cdSize === 0xFFFFFFFF)
            throw fail("zip64");
        if (n > LIM.maxEntries)
            throw fail("entries");
        if (cdOff + cdSize > eo)
            throw fail("zip");
        const list: any[] = [], byName: any = Object.create(null);
        let p = cdOff, total = 0;
        for (let k = 0; k < n; k++) {
            if (p + 46 > eo || u32(u8, p) !== 0x02014B50)
                throw fail("zip");
            const flags = u16(u8, p + 8), method = u16(u8, p + 10), cs = u32(u8, p + 20), us = u32(u8, p + 24), nl = u16(u8, p + 28), xl = u16(u8, p + 30), cl = u16(u8, p + 32), lo = u32(u8, p + 42);
            if (cs === 0xFFFFFFFF || us === 0xFFFFFFFF || lo === 0xFFFFFFFF)
                throw fail("zip64");
            if (flags & 1)
                throw fail("encrypted");
            if (p + 46 + nl + xl + cl > eo)
                throw fail("zip");
            const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
            if (!name || name in byName)
                throw fail("zip");
            if (lo + 30 > u8.length || u32(u8, lo) !== 0x04034B50)
                throw fail("zip");
            const ds = lo + 30 + u16(u8, lo + 26) + u16(u8, lo + 28);
            let end = ds + cs;
            if (end > u8.length)
                throw fail("zip");
            if (flags & 8) {
                end += end + 4 <= u8.length && u32(u8, end) === 0x08074B50 ? 16 : 12;
                if (end > u8.length)
                    throw fail("zip");
            }
            total += us;
            if (total > LIM.maxTotal)
                throw fail("bomb");
            const e = { name, flags, method, cs, us, cdir: u8.subarray(p, p + 46 + nl + xl + cl), local: u8.subarray(lo, end), data: u8.subarray(ds, ds + cs) };
            list.push(e);
            byName[name] = e;
            p += 46 + nl + xl + cl;
        }
        return { list, byName };
    }
    async function pump(u: any, compress: boolean, cap: number) {
        const ts: any = compress ? new (globalThis as any).CompressionStream("deflate-raw") : new (globalThis as any).DecompressionStream("deflate-raw");
        const w = ts.writable.getWriter();
        w.write(u).catch(() => { });
        w.close().catch(() => { });
        const r = ts.readable.getReader(), parts: any[] = [];
        let n = 0;
        for (;;) {
            const x = await r.read();
            if (x.done)
                break;
            n += x.value.length;
            if (cap && n > cap) {
                try {
                    r.cancel();
                }
                catch (e) { }
                throw fail("bomb");
            }
            parts.push(x.value);
        }
        return cat(parts);
    }
    async function readPart(z: any, name: string) {
        const e = z.byName[name];
        if (!e)
            return null;
        if (e.method === 0) {
            if (e.data.length > LIM.maxPart)
                throw fail("bomb");
            return e.data.slice();
        }
        if (e.method !== 8)
            throw fail("method");
        let out: any;
        try {
            out = await pump(e.data, false, Math.min(LIM.maxPart, e.us || LIM.maxPart));
        }
        catch (er: any) {
            if (er && er.code)
                throw er;
            throw fail("zip");
        }
        return out;
    }
    async function readText(z: any, name: string) { const b = await readPart(z, name); return b == null ? null : dec.decode(b); }
    async function rezip(z: any, changes: any) {
        const parts: any[] = [], cds: any[] = [];
        let off = 0, count = 0;
        for (const e of z.list) {
            if (Object.prototype.hasOwnProperty.call(changes, e.name)) {
                let nv = changes[e.name];
                if (nv === null)
                    continue;
                if (typeof nv === "string")
                    nv = enc.encode(nv);
                const comp = await pump(nv, true, 0), crc = crc32(nv), nb = enc.encode(e.name);
                const lh = new Uint8Array(30 + nb.length);
                w32(lh, 0, 0x04034B50);
                w16(lh, 4, 20);
                w16(lh, 6, e.flags & 0x800);
                w16(lh, 8, 8);
                lh[10] = e.cdir[12];
                lh[11] = e.cdir[13];
                lh[12] = e.cdir[14];
                lh[13] = e.cdir[15];
                w32(lh, 14, crc);
                w32(lh, 18, comp.length);
                w32(lh, 22, nv.length);
                w16(lh, 26, nb.length);
                w16(lh, 28, 0);
                lh.set(nb, 30);
                const cd = new Uint8Array(46 + nb.length);
                cd.set(e.cdir.subarray(0, 46));
                w16(cd, 6, 20);
                w16(cd, 8, e.flags & 0x800);
                w16(cd, 10, 8);
                w32(cd, 16, crc);
                w32(cd, 20, comp.length);
                w32(cd, 24, nv.length);
                w16(cd, 28, nb.length);
                w16(cd, 30, 0);
                w16(cd, 32, 0);
                w32(cd, 42, off);
                cd.set(nb, 46);
                parts.push(lh, comp);
                cds.push(cd);
                off += lh.length + comp.length;
            }
            else {
                const cd = e.cdir.slice();
                w32(cd, 42, off);
                parts.push(e.local);
                cds.push(cd);
                off += e.local.length;
            }
            count++;
        }
        const cdStart = off;
        let cdLen = 0;
        for (const c of cds)
            cdLen += c.length;
        const eocd = new Uint8Array(22);
        w32(eocd, 0, 0x06054B50);
        w16(eocd, 8, count);
        w16(eocd, 10, count);
        w32(eocd, 12, cdLen);
        w32(eocd, 16, cdStart);
        return cat(parts.concat(cds, [eocd]));
    }
    function xesc(s: any) {
        return String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function xun(s: any) {
        return String(s || "").replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|amp|lt|gt|quot|apos);/g, (m: string, k: string) => {
            if (k === "amp")
                return "&";
            if (k === "lt")
                return "<";
            if (k === "gt")
                return ">";
            if (k === "quot")
                return "\"";
            if (k === "apos")
                return "'";
            const c = k.charAt(1) === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
            try {
                return String.fromCodePoint(c);
            }
            catch (e) {
                return "";
            }
        });
    }
    function tagEnd(s: string, i: number) {
        let q = "";
        for (let j = i + 1; j < s.length; j++) {
            const ch = s.charAt(j);
            if (q) {
                if (ch === q)
                    q = "";
            }
            else if (ch === "\"" || ch === "'")
                q = ch;
            else if (ch === ">")
                return j;
        }
        return -1;
    }
    function attrsOf(tag: string) {
        const a: any = {}, re = /([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
        const body = tag.replace(/^<[^\s/>]+/, "");
        let m: any;
        while ((m = re.exec(body)))
            a[m[1]] = xun(m[3] != null ? m[3] : m[4]);
        return a;
    }
    function local(n: string) { const i = n.indexOf(":"); return i >= 0 ? n.slice(i + 1) : n; }
    function prefixOf(n: string) { const i = n.indexOf(":"); return i >= 0 ? n.slice(0, i + 1) : ""; }
    function attrBy(a: any, ln: string) { for (const k in a)
        if (k === ln || local(k) === ln)
            return a[k]; return undefined; }
    function xtree(s: string) {
        if (s.length > LIM.maxPart)
            throw fail("bomb");
        const root: any = { n: "#root", a: {}, k: [], s: 0, e: s.length, is: 0, ie: s.length };
        const st: any[] = [root];
        let i = 0, count = 0;
        for (;;) {
            const lt = s.indexOf("<", i);
            if (lt < 0)
                break;
            if (s.startsWith("<!--", lt)) {
                const j = s.indexOf("-->", lt + 4);
                if (j < 0)
                    throw fail("xml");
                i = j + 3;
                continue;
            }
            if (s.startsWith("<![CDATA[", lt)) {
                const j = s.indexOf("]]>", lt);
                if (j < 0)
                    throw fail("xml");
                i = j + 3;
                continue;
            }
            if (s.startsWith("<?", lt)) {
                const j = s.indexOf("?>", lt);
                if (j < 0)
                    throw fail("xml");
                i = j + 2;
                continue;
            }
            if (s.startsWith("<!", lt))
                throw fail("xml");
            const gt = tagEnd(s, lt);
            if (gt < 0)
                throw fail("xml");
            if (s.charAt(lt + 1) === "/") {
                const nm = s.slice(lt + 2, gt).trim();
                let top = st.pop();
                while (top && top.n !== nm && st.length)
                    top = st.pop();
                if (!top || top.n !== nm)
                    throw fail("xml");
                top.ie = lt;
                top.e = gt + 1;
                i = gt + 1;
                continue;
            }
            const tag = s.slice(lt, gt + 1);
            const nm = (/^<([^\s/>]+)/.exec(tag) || [])[1] || "";
            const self = s.charAt(gt - 1) === "/";
            const node: any = { n: nm, a: attrsOf(tag), k: [], s: lt, is: gt + 1, ie: gt + 1, e: gt + 1, self, p: st[st.length - 1] };
            st[st.length - 1].k.push(node);
            if (++count > 400000)
                throw fail("bomb");
            if (!self)
                st.push(node);
            i = gt + 1;
        }
        return root;
    }
    function kids(n: any, ln: string) { return (n && n.k || []).filter((x: any) => local(x.n) === ln); }
    function kid(n: any, ln: string) { return kids(n, ln)[0] || null; }
    function find(n: any, ln: string): any { if (!n)
        return null; for (const x of n.k) {
        if (local(x.n) === ln)
            return x;
        const y = find(x, ln);
        if (y)
            return y;
    } return null; }
    function findAll(n: any, ln: string, out?: any[]) { out = out || []; for (const x of (n && n.k || [])) {
        if (local(x.n) === ln)
            out.push(x);
        findAll(x, ln, out);
    } return out; }
    function inner(s: string, n: any) { return n && !n.self ? s.slice(n.is, n.ie) : ""; }
    function txt(s: string, n: any) { return xun(inner(s, n).replace(/<[^>]*>/g, "")); }
    function splice(s: string, edits: any[]) {
        const L = edits.slice().sort((a: any, b: any) => b.s - a.s || (b.e - b.s) - (a.e - a.s));
        for (let i = 1; i < L.length; i++)
            if (L[i].e > L[i - 1].s && !(L[i].s === L[i - 1].s))
                throw fail("overlap");
        let out = s;
        for (const x of L)
            out = out.slice(0, x.s) + x.t + out.slice(x.e);
        return out;
    }
    function relsPathOf(part: string) { const i = part.lastIndexOf("/"); return (i >= 0 ? part.slice(0, i + 1) : "") + "_rels/" + part.slice(i + 1) + ".rels"; }
    function resolve(base: string, target: string) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target))
            return "";
        let t = target.split("#")[0];
        try {
            t = decodeURIComponent(t);
        }
        catch (e) { }
        const segs = (t.charAt(0) === "/" ? t.slice(1) : base.slice(0, base.lastIndexOf("/") + 1) + t).split("/"), out: string[] = [];
        for (const g of segs) {
            if (g === "..")
                out.pop();
            else if (g && g !== ".")
                out.push(g);
        }
        return out.join("/");
    }
    async function rels(z: any, part: string) {
        const p = relsPathOf(part), s = await readText(z, p), map: any = {};
        if (s == null)
            return { path: p, xml: null, map };
        const t = xtree(s);
        for (const r of findAll(t, "Relationship")) {
            const id = r.a.Id, ext = String(r.a.TargetMode || "") === "External";
            map[id] = { id, type: String(r.a.Type || ""), target: ext ? "" : resolve(part, String(r.a.Target || "")), node: r };
        }
        return { path: p, xml: s, map, tree: t };
    }
    function relOfType(R: any, suffix: string) { for (const k in R.map)
        if (R.map[k].type.endsWith("/" + suffix))
            return R.map[k]; return null; }
    async function mainPart(z: any, fallback: string) {
        const R = await rels(z, "");
        const r = relOfType(R, "officeDocument");
        return r && r.target ? r.target : fallback;
    }
    function colName(c: number) { let s = ""; c = c + 1; while (c > 0) {
        const r = (c - 1) % 26;
        s = String.fromCharCode(65 + r) + s;
        c = Math.floor((c - 1) / 26);
    } return s; }
    function a1(ref: any) {
        const m = /^\$?([A-Za-z]{1,3})\$?([1-9][0-9]{0,6})$/.exec(String(ref || "").trim());
        if (!m)
            return null;
        let c = 0;
        const L = m[1].toUpperCase();
        for (let i = 0; i < L.length; i++)
            c = c * 26 + (L.charCodeAt(i) - 64);
        const r = Number(m[2]) - 1;
        if (c - 1 > 16383 || r > 1048575)
            return null;
        return { r, c: c - 1, ref: L + m[2] };
    }
    function rangeOf(ref: any) {
        const p = String(ref || "").split(":"), a = a1(p[0]), b = a1(p[1] || p[0]);
        return a && b ? { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) } : null;
    }
    function inRange(g: any, r: number, c: number) { return !!g && r >= g.r0 && r <= g.r1 && c >= g.c0 && c <= g.c1; }
    function nextName(name: string, existing?: any[]) {
        const m = /^(.*?)(\.[A-Za-z0-9]{1,8})?$/.exec(String(name || "file")) || [];
        const base = m[1] || "file", ext = m[2] || "";
        const vm = /^(.*)-v([0-9]{1,4})$/.exec(base);
        const root = vm ? vm[1] : base;
        let n = vm ? Number(vm[2]) + 1 : 2;
        for (const x of existing || []) {
            const s = String(x || "");
            if (s.slice(s.length - ext.length).toLowerCase() !== ext.toLowerCase())
                continue;
            const b = s.slice(0, s.length - ext.length);
            if (b === root)
                continue;
            const k = /^(.*)-v([0-9]{1,4})$/.exec(b);
            if (k && k[1] === root)
                n = Math.max(n, Number(k[2]) + 1);
        }
        return (root + "-v" + n + ext).slice(-120);
    }
    function kindOf(name: string) {
        const m = /[.]([A-Za-z0-9]{1,5})$/.exec(String(name || ""));
        const e = m ? m[1].toLowerCase() : "";
        if (e === "xlsx" || e === "xlsm")
            return "xlsx";
        if (e === "xls")
            return "xls";
        if (e === "csv")
            return "csv";
        if (e === "pptx")
            return "pptx";
        if (e === "ppt" || e === "pps" || e === "key" || e === "ppsx")
            return "oldppt";
        return "";
    }
    function guess(s: any) {
        const t = String(s == null ? "" : s);
        if (t === "")
            return { clear: true };
        if (t.charAt(0) === "=" && t.length > 1)
            return { formula: t.slice(1) };
        if (/^-?(0|[1-9][0-9]{0,14})(\.[0-9]{1,15})?$/.test(t.trim()))
            return { value: Number(t.trim()) };
        return { value: t };
    }
    async function book(z: any) {
        const wbPath = await mainPart(z, "xl/workbook.xml");
        const wbXml = await readText(z, wbPath);
        if (wbXml == null)
            throw fail("notxlsx");
        const t = xtree(wbXml), R = await rels(z, wbPath), sheets: any[] = [];
        if (!t.k.length || local(t.k[0].n) !== "workbook")
            throw fail("notxlsx");
        for (const sh of findAll(t, "sheet")) {
            let rid = "";
            for (const k in sh.a)
                if (local(k) === "id" && k !== "sheetId")
                    rid = sh.a[k];
            const rel = R.map[rid];
            if (!rel || !rel.target || !/\/worksheet$/.test(rel.type))
                continue;
            sheets.push({ name: String(sh.a.name || ""), path: rel.target, state: String(sh.a.state || "visible") });
        }
        const pr = find(t, "workbookPr");
        const sst = relOfType(R, "sharedStrings"), sty = relOfType(R, "styles"), cc = relOfType(R, "calcChain");
        return { wbPath, wbXml, tree: t, rels: R, sheets, sst: sst && sst.target, styles: sty && sty.target, calcChain: cc, date1904: !!pr && /^(1|true)$/.test(String(pr.a.date1904 || "")) };
    }
    function pickSheet(B: any, want: any) {
        if (want == null || want === "") {
            const v = B.sheets.find((x: any) => x.state === "visible") || B.sheets[0];
            if (!v)
                throw fail("nosheet");
            return v;
        }
        const s = B.sheets.find((x: any) => x.name === String(want)) || B.sheets.find((x: any) => x.name.toLowerCase() === String(want).toLowerCase());
        if (!s)
            throw fail("nosheet", String(want));
        return s;
    }
    async function sharedStrings(z: any, path: string) {
        const out: string[] = [];
        if (!path)
            return out;
        const s = await readText(z, path);
        if (s == null)
            return out;
        const re = /<([\w.-]+:)?si(?:\s[^>]*)?(\/?)>/g;
        let m: any;
        while ((m = re.exec(s))) {
            if (m[2]) {
                out.push("");
                continue;
            }
            const P = m[1] || "", end = s.indexOf("</" + P + "si>", re.lastIndex);
            if (end < 0)
                break;
            const body = s.slice(re.lastIndex, end).replace(new RegExp("<" + reEsc(P) + "rPh[\\s>][\\s\\S]*?</" + reEsc(P) + "rPh>", "g"), "");
            let v = "", t: any;
            const tr = new RegExp("<" + reEsc(P) + "t(?:\\s[^>]*)?>([\\s\\S]*?)</" + reEsc(P) + "t>", "g");
            while ((t = tr.exec(body)))
                v += xun(t[1]);
            out.push(unX(v));
            re.lastIndex = end;
        }
        return out;
    }
    function unX(s: string) { return s.replace(/_x([0-9A-Fa-f]{4})_/g, (m: string, h: string) => String.fromCharCode(parseInt(h, 16))); }
    function reEsc(s: string) { return s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&"); }
    async function dateStyles(z: any, path: string) {
        const out: any = {};
        if (!path)
            return out;
        const s = await readText(z, path);
        if (s == null)
            return out;
        const t = xtree(s), fmts: any = {};
        for (const f of findAll(find(t, "numFmts") || { k: [] }, "numFmt"))
            fmts[f.a.numFmtId] = String(f.a.formatCode || "");
        const xfs = kids(find(t, "cellXfs"), "xf");
        xfs.forEach((x: any, i: number) => {
            const id = Number(x.a.numFmtId || 0);
            let d = (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58);
            if (!d && fmts[id] != null)
                d = /[ymdhs]/i.test(fmts[id].replace(/"[^"]*"|\[[^\]]*\]|\\./g, "").replace(/General/gi, ""));
            if (d)
                out[i] = 1;
        });
        return out;
    }
    function serialDate(v: number, d1904: boolean) {
        if (!isFinite(v))
            return "";
        const ms = Math.round((v + (d1904 ? 1462 : 0) - 25569) * 86400000);
        const d = new Date(ms);
        if (isNaN(d.getTime()))
            return "";
        const iso = d.toISOString();
        return Math.abs(v - Math.floor(v)) < 1e-9 ? iso.slice(0, 10) : iso.slice(0, 19).replace("T", " ");
    }
    function sheetBounds(xml: string) {
        const m = /<([\w.-]+:)?worksheet[\s>]/.exec(xml);
        const P = m && m[1] || "";
        const open = new RegExp("<" + reEsc(P) + "sheetData(?=[\\s/>])").exec(xml);
        if (!open)
            throw fail("xml");
        const gt = tagEnd(xml, open.index);
        if (gt < 0)
            throw fail("xml");
        if (xml.charAt(gt - 1) === "/")
            return { P, s: open.index, e: gt + 1, is: gt + 1, ie: gt + 1, self: true };
        const close = xml.indexOf("</" + P + "sheetData>", gt);
        if (close < 0)
            throw fail("xml");
        return { P, s: open.index, e: close + ("</" + P + "sheetData>").length, is: gt + 1, ie: close, self: false };
    }
    function scanRows(xml: string, B: any) {
        const out: any[] = [];
        if (B.self)
            return out;
        const re = new RegExp("<" + reEsc(B.P) + "row(?=[\\s/>])", "g");
        re.lastIndex = B.is;
        let m: any, prev = -1;
        while ((m = re.exec(xml)) && m.index < B.ie) {
            const gt = tagEnd(xml, m.index);
            if (gt < 0)
                throw fail("xml");
            const tag = xml.slice(m.index, gt + 1), a = attrsOf(tag), self = xml.charAt(gt - 1) === "/";
            let e = gt + 1, ie = gt + 1;
            if (!self) {
                ie = xml.indexOf("</" + B.P + "row>", gt);
                if (ie < 0)
                    throw fail("xml");
                e = ie + ("</" + B.P + "row>").length;
            }
            const r = a.r ? Number(a.r) - 1 : prev + 1;
            out.push({ r, s: m.index, e, is: gt + 1, ie, self, tag, a, implicit: !a.r });
            prev = r;
            re.lastIndex = e;
        }
        return out;
    }
    function scanCells(xml: string, P: string, row: any) {
        const out: any[] = [];
        if (row.self)
            return out;
        const re = new RegExp("<" + reEsc(P) + "c(?=[\\s/>])", "g");
        re.lastIndex = row.is;
        let m: any, prev = -1;
        while ((m = re.exec(xml)) && m.index < row.ie) {
            const gt = tagEnd(xml, m.index);
            if (gt < 0)
                throw fail("xml");
            const tag = xml.slice(m.index, gt + 1), a = attrsOf(tag), self = xml.charAt(gt - 1) === "/";
            let e = gt + 1, ie = gt + 1;
            if (!self) {
                ie = xml.indexOf("</" + P + "c>", gt);
                if (ie < 0 || ie > row.ie)
                    throw fail("xml");
                e = ie + ("</" + P + "c>").length;
            }
            const ad = a.r ? a1(a.r) : null;
            const c = ad ? ad.c : prev + 1;
            out.push({ c, s: m.index, e, is: gt + 1, ie, self, tag, a, implicit: !ad, gt });
            prev = c;
            re.lastIndex = e;
        }
        return out;
    }
    function cellParts(xml: string, P: string, cell: any) {
        const body = cell.self ? "" : xml.slice(cell.is, cell.ie);
        const fm = new RegExp("<" + reEsc(P) + "f(\\s[^>]*)?(/>|>([\\s\\S]*?)</" + reEsc(P) + "f>)").exec(body);
        const vm = new RegExp("<" + reEsc(P) + "v(?:\\s[^>]*)?>([\\s\\S]*?)</" + reEsc(P) + "v>").exec(body);
        let is: any = null;
        const im = new RegExp("<" + reEsc(P) + "is(?:\\s[^>]*)?>([\\s\\S]*?)</" + reEsc(P) + "is>").exec(body);
        if (im) {
            let v = "", t: any;
            const b2 = im[1].replace(new RegExp("<" + reEsc(P) + "rPh[\\s>][\\s\\S]*?</" + reEsc(P) + "rPh>", "g"), "");
            const tr = new RegExp("<" + reEsc(P) + "t(?:\\s[^>]*)?>([\\s\\S]*?)</" + reEsc(P) + "t>", "g");
            while ((t = tr.exec(b2)))
                v += xun(t[1]);
            is = unX(v);
        }
        return { f: fm ? { a: attrsOf("<f" + (fm[1] || "") + ">"), text: fm[3] != null ? xun(fm[3]) : "" } : null, v: vm ? xun(vm[1]) : null, is };
    }
    function cellValue(parts: any, t: string, sst: string[], dates: any, sIdx: any, d1904: boolean) {
        if (t === "s") {
            const i = Number(parts.v);
            return { type: "s", v: parts.v == null ? "" : (sst[i] != null ? sst[i] : "") };
        }
        if (t === "inlineStr")
            return { type: "s", v: parts.is != null ? parts.is : "" };
        if (t === "str")
            return { type: "s", v: parts.v == null ? "" : parts.v };
        if (t === "b")
            return { type: "b", v: parts.v === "1" || parts.v === "true" };
        if (t === "e")
            return { type: "e", v: parts.v == null ? "" : parts.v };
        if (parts.v == null || parts.v === "")
            return { type: "z", v: null };
        const n = Number(parts.v);
        if (sIdx != null && dates[sIdx])
            return { type: "d", v: n, date: serialDate(n, d1904) };
        return { type: "n", v: n };
    }
    async function xlsxRead(u8: any, opts?: any) {
        opts = opts || {};
        const z = unzip(u8), B = await book(z);
        const sh = pickSheet(B, opts.sheet);
        const sst = await sharedStrings(z, B.sst), dates = await dateStyles(z, B.styles);
        const out: any = { sheets: [], sheet: sh.name, cells: [], truncated: false };
        for (const s of B.sheets) {
            let dim = "";
            if (s === sh || B.sheets.length <= 30) {
                const x = await readText(z, s.path);
                if (x) {
                    const m = /<([\w.-]+:)?dimension\s[^>]*ref="([^"]*)"/.exec(x.slice(0, 4000));
                    dim = m ? m[2] : "";
                }
            }
            out.sheets.push({ name: s.name, hidden: s.state !== "visible", used: dim });
        }
        const xml = await readText(z, sh.path);
        if (xml == null)
            throw fail("nosheet");
        const SB = sheetBounds(xml), want = opts.range ? rangeOf(opts.range) : null;
        if (opts.range && !want)
            throw fail("cell", String(opts.range));
        const cap = Math.max(1, Math.min(5000, Number(opts.maxCells) || 2000));
        for (const row of scanRows(xml, SB)) {
            if (want && (row.r < want.r0 || row.r > want.r1))
                continue;
            for (const c of scanCells(xml, SB.P, row)) {
                if (want && (c.c < want.c0 || c.c > want.c1))
                    continue;
                const p = cellParts(xml, SB.P, c), val = cellValue(p, String(c.a.t || "n"), sst, dates, c.a.s, B.date1904);
                if (val.type === "z" && !p.f)
                    continue;
                if (out.cells.length >= cap) {
                    out.truncated = true;
                    return out;
                }
                const cell: any = { ref: colName(c.c) + (row.r + 1), type: val.type, v: val.v };
                if (val.date)
                    cell.date = val.date;
                if (p.f)
                    cell.f = p.f.text ? p.f.text : (p.f.a.t === "shared" ? "(shared:" + (p.f.a.si || "") + ")" : "");
                out.cells.push(cell);
            }
        }
        return out;
    }
    function newCell(P: string, ref: string, old: any, ed: any) {
        const s = old && old.a.s != null ? " s=\"" + xesc(old.a.s) + "\"" : "";
        const a = "<" + P + "c r=\"" + ref + "\"" + s;
        if (ed.k === "clear")
            return a + "/>";
        if (ed.k === "f")
            return a + "><" + P + "f>" + xesc(ed.v) + "</" + P + "f></" + P + "c>";
        if (ed.k === "n")
            return a + "><" + P + "v>" + ed.v + "</" + P + "v></" + P + "c>";
        if (ed.k === "b")
            return a + " t=\"b\"><" + P + "v>" + (ed.v ? 1 : 0) + "</" + P + "v></" + P + "c>";
        return a + " t=\"inlineStr\"><" + P + "is><" + P + "t xml:space=\"preserve\">" + xesc(ed.v) + "</" + P + "t></" + P + "is></" + P + "c>";
    }
    function normEdit(x: any) {
        const ad = a1(x && (x.cell || x.ref));
        if (!ad)
            throw fail("cell", String(x && (x.cell || x.ref) || ""));
        if (x.formula != null && String(x.formula).trim() !== "") {
            const f = String(x.formula).trim().replace(/^=/, "");
            if (!f || f.length > 8000)
                throw fail("formula", ad.ref);
            return { r: ad.r, c: ad.c, ref: ad.ref, k: "f", v: f };
        }
        const v = x.value;
        if (v === null || v === undefined || v === "")
            return { r: ad.r, c: ad.c, ref: ad.ref, k: "clear", v: null };
        if (typeof v === "number") {
            if (!isFinite(v))
                throw fail("number", ad.ref);
            return { r: ad.r, c: ad.c, ref: ad.ref, k: "n", v: String(v) };
        }
        if (typeof v === "boolean")
            return { r: ad.r, c: ad.c, ref: ad.ref, k: "b", v };
        const s = String(v);
        if (s.length > 32767)
            throw fail("long", ad.ref);
        return { r: ad.r, c: ad.c, ref: ad.ref, k: "s", v: s };
    }
    async function tablesOf(z: any, sheetPath: string) {
        const R = await rels(z, sheetPath), out: any[] = [];
        for (const k in R.map) {
            const r = R.map[k];
            if (!r.type.endsWith("/table") || !r.target)
                continue;
            const s = await readText(z, r.target);
            if (!s)
                continue;
            const m = /<([\w.-]+:)?table\s[^>]*>/.exec(s);
            if (!m)
                continue;
            const a = attrsOf(m[0]), g = rangeOf(a.ref);
            const hr = a.headerRowCount == null ? 1 : Number(a.headerRowCount);
            if (g && hr > 0)
                out.push({ name: a.displayName || a.name || "", r: g.r0, c0: g.c0, c1: g.c1 });
        }
        return out;
    }
    function sheetEdits(xml: string, edits: any[], tables: any[]) {
        const B = sheetBounds(xml), P = B.P;
        const arrays: any[] = [];
        const fre = new RegExp("<" + reEsc(P) + "f\\s[^>]*>", "g");
        let fm: any;
        fre.lastIndex = B.is;
        while ((fm = fre.exec(xml)) && fm.index < B.ie) {
            const a = attrsOf(fm[0]);
            if (a.t === "array" && a.ref) {
                const g = rangeOf(a.ref);
                if (g)
                    arrays.push(g);
            }
        }
        for (const ed of edits) {
            if (arrays.some((g) => inRange(g, ed.r, ed.c)))
                throw fail("array", ed.ref);
            for (const t of tables)
                if (ed.r === t.r && ed.c >= t.c0 && ed.c <= t.c1)
                    throw fail("tablehead", ed.ref);
        }
        const rows = scanRows(xml, B);
        if (rows.some((r: any) => r.implicit))
            throw fail("rowsnoref");
        const byRow: any = {};
        for (const ed of edits)
            (byRow[ed.r] = byRow[ed.r] || []).push(ed);
        const sp: any[] = [];
        let touchedFormula = false;
        const newRows: any[] = [];
        for (const rk of Object.keys(byRow)) {
            const r = Number(rk), list = byRow[rk].slice().sort((a: any, b: any) => a.c - b.c);
            const row = rows.find((x: any) => x.r === r);
            if (!row) {
                newRows.push({ r, text: "<" + P + "row r=\"" + (r + 1) + "\">" + list.map((ed: any) => newCell(P, ed.ref, null, ed)).join("") + "</" + P + "row>" });
                for (const ed of list)
                    if (ed.k === "f")
                        touchedFormula = true;
                continue;
            }
            const cells = scanCells(xml, P, row);
            const ins: any = {}, edited = new Set();
            let tailIns = "";
            for (const ed of list) {
                const old = cells.find((c: any) => c.c === ed.c);
                if (ed.k === "f")
                    touchedFormula = true;
                if (old) {
                    const parts = cellParts(xml, P, old);
                    if (parts.f) {
                        if (parts.f.a.t === "shared" && parts.f.a.ref)
                            throw fail("shared", ed.ref);
                        touchedFormula = true;
                    }
                    edited.add(old);
                    sp.push({ s: old.s, e: old.e, t: newCell(P, ed.ref, old, ed) });
                }
                else {
                    const next = cells.find((c: any) => c.c > ed.c);
                    const t = newCell(P, ed.ref, null, ed);
                    if (next)
                        ins[next.s] = (ins[next.s] || "") + t;
                    else
                        tailIns += t;
                }
            }
            for (const c of cells)
                if (c.implicit && !edited.has(c))
                    sp.push({ s: c.s, e: c.s + P.length + 2, t: "<" + P + "c r=\"" + colName(c.c) + (r + 1) + "\"" });
            for (const k in ins)
                sp.push({ s: Number(k), e: Number(k), t: ins[k] });
            let rowTag = row.tag;
            if (row.a.spans) {
                const g = String(row.a.spans).split(":").map(Number);
                if (list.some((ed: any) => ed.c + 1 < g[0] || ed.c + 1 > g[1]))
                    rowTag = rowTag.replace(/\sspans\s*=\s*("[^"]*"|'[^']*')/, "");
            }
            if (row.self) {
                sp.push({ s: row.s, e: row.e, t: rowTag.replace(/\s*\/>$/, ">") + tailIns + "</" + P + "row>" });
            }
            else {
                if (rowTag !== row.tag)
                    sp.push({ s: row.s, e: row.is, t: rowTag });
                if (tailIns) {
                    const last = cells[cells.length - 1];
                    const at = last ? last.e : row.is;
                    sp.push({ s: at, e: at, t: tailIns });
                }
            }
        }
        if (newRows.length) {
            newRows.sort((a: any, b: any) => a.r - b.r);
            if (B.self) {
                const open = xml.slice(B.s, B.e).replace(/\s*\/>$/, ">");
                sp.push({ s: B.s, e: B.e, t: open + newRows.map((x: any) => x.text).join("") + "</" + P + "sheetData>" });
            }
            else {
                const at: any = {};
                for (const nr of newRows) {
                    const next = rows.find((x: any) => x.r > nr.r);
                    const pos = next ? next.s : B.ie;
                    at[pos] = (at[pos] || "") + nr.text;
                }
                for (const k in at)
                    sp.push({ s: Number(k), e: Number(k), t: at[k] });
            }
        }
        const merged: any[] = [], seenIns: any = {};
        for (const x of sp) {
            if (x.s === x.e) {
                if (seenIns[x.s] != null) {
                    merged[seenIns[x.s]].t += x.t;
                    continue;
                }
                seenIns[x.s] = merged.length;
            }
            merged.push({ s: x.s, e: x.e, t: x.t });
        }
        let out = splice(xml, merged);
        const dm = new RegExp("<" + reEsc(P) + "dimension\\s[^>]*ref=\"([^\"]*)\"[^>]*>").exec(out);
        if (dm) {
            const g = rangeOf(dm[1]);
            if (g) {
                let r0 = g.r0, c0 = g.c0, r1 = g.r1, c1 = g.c1;
                for (const ed of edits) {
                    r0 = Math.min(r0, ed.r);
                    c0 = Math.min(c0, ed.c);
                    r1 = Math.max(r1, ed.r);
                    c1 = Math.max(c1, ed.c);
                }
                const ref = colName(c0) + (r0 + 1) + ":" + colName(c1) + (r1 + 1);
                if (ref !== dm[1] && !(r0 === r1 && c0 === c1 && dm[1] === ref.split(":")[0]))
                    out = out.slice(0, dm.index) + dm[0].replace(/ref="[^"]*"/, "ref=\"" + ref + "\"") + out.slice(dm.index + dm[0].length);
            }
        }
        return { xml: out, touchedFormula };
    }
    function calcOnLoad(wbXml: string) {
        const m = /<([\w.-]+:)?workbook[\s>]/.exec(wbXml), P = m && m[1] || "";
        const cm = new RegExp("<" + reEsc(P) + "calcPr(?=[\\s/>])").exec(wbXml);
        if (cm) {
            const gt = tagEnd(wbXml, cm.index), tag = wbXml.slice(cm.index, gt + 1);
            let nt: string;
            if (/\sfullCalcOnLoad\s*=/.test(tag))
                nt = tag.replace(/(\sfullCalcOnLoad\s*=\s*)("[^"]*"|'[^']*')/, "$1\"1\"");
            else
                nt = tag.replace(/\s*(\/?)>$/, " fullCalcOnLoad=\"1\"$1>");
            return wbXml.slice(0, cm.index) + nt + wbXml.slice(gt + 1);
        }
        for (const ln of ["definedNames", "externalReferences", "functionGroups", "sheets"]) {
            const close = new RegExp("</" + reEsc(P) + ln + ">").exec(wbXml);
            let at = close ? close.index + close[0].length : -1;
            if (at < 0) {
                const sc = new RegExp("<" + reEsc(P) + ln + "(\\s[^>]*)?/>").exec(wbXml);
                if (sc)
                    at = sc.index + sc[0].length;
            }
            if (at >= 0)
                return wbXml.slice(0, at) + "<" + P + "calcPr fullCalcOnLoad=\"1\"/>" + wbXml.slice(at);
        }
        return wbXml;
    }
    async function xlsxPatch(u8: any, edits: any[]) {
        if (!Array.isArray(edits) || !edits.length)
            throw fail("noedits");
        if (edits.length > 500)
            throw fail("toomany");
        const z = unzip(u8), B = await book(z), changes: any = {}, changed: any[] = [];
        const bySheet: any = {};
        for (const x of edits) {
            const sh = pickSheet(B, x && x.sheet);
            const ed = normEdit(x);
            const L = bySheet[sh.path] = bySheet[sh.path] || { sh, list: [] };
            const dup = L.list.findIndex((y: any) => y.r === ed.r && y.c === ed.c);
            if (dup >= 0)
                L.list.splice(dup, 1);
            L.list.push(ed);
        }
        let formula = false;
        for (const k in bySheet) {
            const { sh, list } = bySheet[k];
            const xml = await readText(z, sh.path);
            if (xml == null)
                throw fail("nosheet", sh.name);
            const res = sheetEdits(xml, list, await tablesOf(z, sh.path));
            changes[sh.path] = res.xml;
            if (res.touchedFormula)
                formula = true;
            for (const ed of list)
                changed.push({ sheet: sh.name, cell: ed.ref });
        }
        changes[B.wbPath] = calcOnLoad(B.wbXml);
        if (formula && B.calcChain && z.byName[B.calcChain.target]) {
            changes[B.calcChain.target] = null;
            const R = B.rels;
            if (R.xml) {
                const n = B.calcChain.node;
                changes[R.path] = R.xml.slice(0, n.s) + R.xml.slice(n.e);
            }
            const ct = await readText(z, "[Content_Types].xml");
            if (ct) {
                const re = new RegExp("<([\\w.-]+:)?Override\\s[^>]*PartName=\"/" + reEsc(B.calcChain.target) + "\"[^>]*/>");
                const m = re.exec(ct);
                if (m)
                    changes["[Content_Types].xml"] = ct.slice(0, m.index) + ct.slice(m.index + m[0].length);
            }
        }
        return { bytes: await rezip(z, changes), changed };
    }
    function csvDelim(text: string) {
        const line = text.slice(0, 4000).split(/\r?\n/)[0] || "";
        let best = ",", n = -1;
        for (const d of [",", ";", "\t"]) {
            const k = line.split(d).length;
            if (k > n) {
                n = k;
                best = d;
            }
        }
        return best;
    }
    function csvRecords(text: string, d: string) {
        const recs: any[] = [];
        let i = 0, cells: string[] = [], cur = "", q = false, start = 0, any = false;
        const push = (end: number) => { cells.push(cur); recs.push({ cells, s: start, e: end }); cells = []; cur = ""; any = false; };
        while (i < text.length) {
            const ch = text.charAt(i);
            if (q) {
                if (ch === "\"") {
                    if (text.charAt(i + 1) === "\"") {
                        cur += "\"";
                        i += 2;
                        continue;
                    }
                    q = false;
                    i++;
                    continue;
                }
                cur += ch;
                i++;
                continue;
            }
            if (ch === "\"" && cur === "") {
                q = true;
                any = true;
                i++;
                continue;
            }
            if (ch === d) {
                cells.push(cur);
                cur = "";
                any = true;
                i++;
                continue;
            }
            if (ch === "\r" || ch === "\n") {
                const e = i;
                i += ch === "\r" && text.charAt(i + 1) === "\n" ? 2 : 1;
                push(e);
                start = i;
                continue;
            }
            cur += ch;
            any = true;
            i++;
        }
        if (any || cur !== "" || cells.length)
            push(text.length);
        return recs;
    }
    function csvCell(v: string, d: string) { return /[",\r\n;\t]/.test(v) || v !== v.trim() ? "\"" + v.replace(/"/g, "\"\"") + "\"" : v; }
    function csvPatch(text: string, edits: any[]) {
        if (!Array.isArray(edits) || !edits.length)
            throw fail("noedits");
        const bom = text.charCodeAt(0) === 0xFEFF ? "﻿" : "";
        const body = bom ? text.slice(1) : text;
        const d = csvDelim(body), eol = /\r\n/.test(body.slice(0, 20000)) ? "\r\n" : "\n";
        const recs = csvRecords(body, d), byRow: any = {}, changed: any[] = [];
        for (const x of edits) {
            const ed = normEdit(x);
            const v = ed.k === "clear" ? "" : ed.k === "f" ? "=" + ed.v : ed.k === "b" ? (ed.v ? "TRUE" : "FALSE") : String(ed.v);
            (byRow[ed.r] = byRow[ed.r] || []).push({ c: ed.c, v });
            changed.push({ sheet: "", cell: ed.ref });
        }
        const maxR = Math.max.apply(null, Object.keys(byRow).map(Number));
        const sp: any[] = [];
        let tail = "";
        for (let r = 0; r <= maxR; r++) {
            if (!byRow[r] && r < recs.length)
                continue;
            const cells = r < recs.length ? recs[r].cells.slice() : [];
            for (const e of byRow[r] || []) {
                while (cells.length <= e.c)
                    cells.push("");
                cells[e.c] = e.v;
            }
            const line = cells.map((v: string) => csvCell(v, d)).join(d);
            if (r < recs.length)
                sp.push({ s: recs[r].s, e: recs[r].e, t: line });
            else
                tail += line + eol;
        }
        let out = splice(body, sp);
        if (tail)
            out += (out && !/\r?\n$/.test(out) ? eol : "") + tail;
        return { text: bom + out, changed };
    }
    function csvRead(text: string, opts?: any) {
        opts = opts || {};
        const body = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
        const recs = csvRecords(body, csvDelim(body)), want = opts.range ? rangeOf(opts.range) : null;
        const cap = Math.max(1, Math.min(5000, Number(opts.maxCells) || 2000)), out: any = { sheets: [{ name: "", hidden: false, used: "" }], sheet: "", cells: [], truncated: false };
        let mc = 0;
        recs.forEach((r: any) => { mc = Math.max(mc, r.cells.length); });
        if (recs.length)
            out.sheets[0].used = "A1:" + colName(Math.max(0, mc - 1)) + recs.length;
        for (let r = 0; r < recs.length; r++) {
            if (want && (r < want.r0 || r > want.r1))
                continue;
            const cells = recs[r].cells;
            for (let c = 0; c < cells.length; c++) {
                if (want && (c < want.c0 || c > want.c1))
                    continue;
                if (cells[c] === "")
                    continue;
                if (out.cells.length >= cap) {
                    out.truncated = true;
                    return out;
                }
                out.cells.push({ ref: colName(c) + (r + 1), type: "s", v: cells[c] });
            }
        }
        return out;
    }
    async function deck(z: any) {
        const pp = await mainPart(z, "ppt/presentation.xml");
        const px = await readText(z, pp);
        if (px == null)
            throw fail("notpptx");
        const t = xtree(px), R = await rels(z, pp), sz = find(t, "sldSz");
        if (!t.k.length || local(t.k[0].n) !== "presentation")
            throw fail("notpptx");
        const w = Number(sz && sz.a.cx) || 12192000, h = Number(sz && sz.a.cy) || 6858000;
        const slides: any[] = [];
        for (const s of findAll(find(t, "sldIdLst") || { k: [] }, "sldId")) {
            let rid = "";
            for (const k in s.a)
                if (local(k) === "id" && k !== "id")
                    rid = s.a[k];
            const rel = R.map[rid];
            if (rel && rel.target && z.byName[rel.target])
                slides.push(rel.target);
        }
        return { w, h, slides };
    }
    function xfrmOf(n: any) {
        const x = kid(n, "xfrm") || kid(kid(n, "spPr"), "xfrm") || kid(kid(n, "grpSpPr"), "xfrm");
        if (!x)
            return null;
        const off = kid(x, "off"), ext = kid(x, "ext"), co = kid(x, "chOff"), ce = kid(x, "chExt");
        if (!off || !ext)
            return null;
        const r: any = { x: Number(off.a.x) || 0, y: Number(off.a.y) || 0, w: Number(ext.a.cx) || 0, h: Number(ext.a.cy) || 0 };
        if (co && ce) {
            r.cx = Number(co.a.x) || 0;
            r.cy = Number(co.a.y) || 0;
            r.cw = Number(ce.a.cx) || r.w;
            r.ch = Number(ce.a.cy) || r.h;
        }
        return r;
    }
    function phOf(n: any) {
        const nv = n.k.find((x: any) => /^nv/.test(local(x.n)));
        const ph = nv && find(nv, "ph");
        return ph ? { type: String(ph.a.type || "body"), idx: ph.a.idx != null ? String(ph.a.idx) : "" } : null;
    }
    function idOf(n: any) { const nv = n.k.find((x: any) => /^nv/.test(local(x.n))); const c = nv && kid(nv, "cNvPr"); return c ? { id: String(c.a.id || ""), name: String(c.a.name || "") } : { id: "", name: "" }; }
    function colorOf(s: string, n: any) {
        const f = n && kid(n, "solidFill");
        const c = f && (kid(f, "srgbClr"));
        return c && /^[0-9A-Fa-f]{6}$/.test(String(c.a.val || "")) ? "#" + c.a.val : "";
    }
    function parasOf(s: string, body: any) {
        const out: any[] = [];
        for (const p of kids(body, "p")) {
            const pPr = kid(p, "pPr"), runs: any[] = [];
            for (const r of p.k) {
                const ln = local(r.n);
                if (ln === "r" || ln === "fld") {
                    const rp = kid(r, "rPr");
                    runs.push({ t: txt(s, kid(r, "t")), sz: rp && rp.a.sz ? Number(rp.a.sz) / 100 : 0, b: !!rp && rp.a.b === "1", i: !!rp && rp.a.i === "1", u: !!rp && !!rp.a.u && rp.a.u !== "none", color: colorOf(s, rp) });
                }
                else if (ln === "br")
                    runs.push({ br: true, t: "\n" });
            }
            const ep = kid(p, "endParaRPr");
            out.push({ algn: pPr && pPr.a.algn || "", runs, sz: ep && ep.a.sz ? Number(ep.a.sz) / 100 : 0 });
        }
        return out;
    }
    function parasText(P: any[]) { return P.map((p: any) => p.runs.map((r: any) => r.t).join("")).join("\n"); }
    async function layoutBoxes(z: any, slidePath: string) {
        const out: any = { lay: [], mas: [] };
        const R = await rels(z, slidePath), lr = relOfType(R, "slideLayout");
        if (!lr || !lr.target)
            return out;
        const ls = await readText(z, lr.target);
        if (ls) {
            const t = xtree(ls);
            out.lay = findAll(t, "sp").map((n: any) => ({ ph: phOf(n), x: xfrmOf(n) })).filter((x: any) => x.ph && x.x);
        }
        const R2 = await rels(z, lr.target), mr = relOfType(R2, "slideMaster");
        if (mr && mr.target) {
            const ms = await readText(z, mr.target);
            if (ms) {
                const t = xtree(ms);
                out.mas = findAll(t, "sp").map((n: any) => ({ ph: phOf(n), x: xfrmOf(n) })).filter((x: any) => x.ph && x.x);
            }
        }
        return out;
    }
    function phBox(L: any, ph: any) {
        const same = (a: any) => (ph.idx && a.ph.idx === ph.idx) || (!ph.idx && a.ph.type === ph.type);
        const kind = (t: string) => (t === "ctrTitle" ? "title" : t === "subTitle" || t === "obj" ? "body" : t);
        const hit = L.lay.find(same) || L.lay.find((a: any) => kind(a.ph.type) === kind(ph.type)) || L.mas.find((a: any) => kind(a.ph.type) === kind(ph.type));
        return hit ? hit.x : null;
    }
    async function pptxRead(u8: any, opts?: any) {
        opts = opts || {};
        const z = unzip(u8), D = await deck(z), slides: any[] = [];
        const only = opts.slide ? Number(opts.slide) : 0;
        for (let i = 0; i < D.slides.length; i++) {
            if (only && only !== i + 1)
                continue;
            const path = D.slides[i], s = await readText(z, path);
            if (s == null)
                continue;
            const t = xtree(s), R = await rels(z, path), L = await layoutBoxes(z, path), shapes: any[] = [];
            const tree = find(t, "spTree");
            const bgc = (() => { const bg = find(t, "bgPr"); return bg ? colorOf(s, bg) : ""; })();
            const walk = async (node: any, tf: any) => {
                for (const n of node.k) {
                    const ln = local(n.n);
                    if (ln === "grpSp") {
                        const g = xfrmOf(n);
                        let sub = tf;
                        if (g && g.cw && g.ch)
                            sub = (b: any) => tf({ x: g.x + (b.x - g.cx) * g.w / g.cw, y: g.y + (b.y - g.cy) * g.h / g.ch, w: b.w * g.w / g.cw, h: b.h * g.h / g.ch });
                        await walk(n, sub);
                        continue;
                    }
                    if (ln !== "sp" && ln !== "pic" && ln !== "graphicFrame" && ln !== "cxnSp")
                        continue;
                    const nm = idOf(n), ph = phOf(n);
                    let box = xfrmOf(n);
                    if (!box && ph)
                        box = phBox(L, ph);
                    const b = box ? tf(box) : null;
                    const sh: any = { id: nm.id, name: nm.name, kind: "other", x: b ? b.x : 0, y: b ? b.y : 0, w: b ? b.w : 0, h: b ? b.h : 0, text: "" };
                    if (ph)
                        sh.ph = ph.type;
                    if (ln === "sp") {
                        const body = kid(n, "txBody");
                        sh.fill = colorOf(s, kid(n, "spPr"));
                        if (body) {
                            sh.kind = "text";
                            sh.paras = parasOf(s, body);
                            sh.text = parasText(sh.paras);
                        }
                    }
                    else if (ln === "pic") {
                        sh.kind = "pic";
                        const blip = find(n, "blip");
                        let rid = "";
                        if (blip)
                            for (const k in blip.a)
                                if (local(k) === "embed")
                                    rid = blip.a[k];
                        const rel = R.map[rid];
                        if (rel && rel.target) {
                            sh.media = rel.target;
                            if (opts.withMedia && /\.(png|jpe?g|gif|webp|bmp)$/i.test(rel.target)) {
                                try {
                                    sh.bytes = await readPart(z, rel.target);
                                }
                                catch (e) { }
                            }
                        }
                    }
                    else if (ln === "graphicFrame") {
                        const tbl = find(n, "tbl");
                        if (tbl) {
                            sh.kind = "table";
                            sh.rows = kids(tbl, "tr").map((tr: any) => kids(tr, "tc").map((tc: any) => { const tb = kid(tc, "txBody"); return tb ? parasText(parasOf(s, tb)) : ""; }));
                            sh.text = sh.rows.map((r: any) => r.join(" | ")).join("\n");
                        }
                        else if (find(n, "chart"))
                            sh.what = "chart";
                    }
                    if (sh.kind === "other" && ln === "cxnSp")
                        continue;
                    shapes.push(sh);
                }
            };
            if (tree)
                await walk(tree, (b: any) => b);
            slides.push({ n: i + 1, path, bg: bgc, shapes });
        }
        return { w: D.w, h: D.h, count: D.slides.length, slides };
    }
    function findShape(n: any, id: string): any {
        for (const x of n.k) {
            const ln = local(x.n);
            if (ln === "sp" || ln === "pic" || ln === "graphicFrame" || ln === "cxnSp") {
                if (idOf(x).id === id)
                    return x;
            }
            if (ln === "grpSp" || ln === "spTree") {
                const y = findShape(x, id);
                if (y)
                    return y;
            }
        }
        return null;
    }
    function slideText(s: string, shapeId: any, text: any) {
        const t = xtree(s), tree = find(t, "spTree");
        const sp = tree && findShape(tree, String(shapeId));
        if (!sp)
            throw fail("noshape", String(shapeId));
        if (local(sp.n) !== "sp")
            throw fail("notext", String(shapeId));
        const body = kid(sp, "txBody");
        if (!body || body.self)
            throw fail("notext", String(shapeId));
        const ps = kids(body, "p");
        const A = ps.length ? prefixOf(ps[0].n) : prefixOf(body.k[0] ? body.k[0].n : "a:bodyPr") || "a:";
        const lines = String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n");
        if (lines.length > 500 || String(text).length > 50000)
            throw fail("long");
        const head = ps.length ? s.slice(body.is, ps[0].s) : inner(s, body);
        const tail = ps.length ? s.slice(ps[ps.length - 1].e, body.ie) : "";
        const piece = (n: any) => (n ? s.slice(n.s, n.e) : "");
        const out: string[] = [];
        lines.forEach((line: string, i: number) => {
            const old = ps[i];
            if (old && parasText(parasOf(s, { k: [old] })) === line) {
                out.push(piece(old));
                return;
            }
            const tpl = ps[Math.min(i, ps.length - 1)] || null;
            const pPr = tpl ? piece(kid(tpl, "pPr")) : "";
            const firstRun = tpl ? tpl.k.find((x: any) => local(x.n) === "r") : null;
            let rPr = firstRun ? piece(kid(firstRun, "rPr")) : "";
            const ep = tpl ? kid(tpl, "endParaRPr") : null;
            if (!rPr && ep)
                rPr = piece(ep).replace(new RegExp("^<" + reEsc(A) + "endParaRPr"), "<" + A + "rPr").replace(new RegExp("</" + reEsc(A) + "endParaRPr>$"), "</" + A + "rPr>");
            out.push("<" + A + "p>" + pPr + (line ? "<" + A + "r>" + rPr + "<" + A + "t>" + xesc(line) + "</" + A + "t></" + A + "r>" : "") + piece(ep) + "</" + A + "p>");
        });
        return s.slice(0, body.is) + head + out.join("") + tail + s.slice(body.ie);
    }
    async function pptxPatch(u8: any, edits: any[]) {
        if (!Array.isArray(edits) || !edits.length)
            throw fail("noedits");
        if (edits.length > 200)
            throw fail("toomany");
        const z = unzip(u8), D = await deck(z), changes: any = {}, changed: any[] = [];
        for (const e of edits) {
            const n = Number(e && e.slide);
            if (!(n >= 1 && n <= D.slides.length))
                throw fail("noslide", String(e && e.slide));
            const path = D.slides[n - 1];
            const cur = changes[path] != null ? changes[path] : await readText(z, path);
            changes[path] = slideText(cur, e.id, e.text);
            changed.push({ slide: n, id: String(e.id) });
        }
        return { bytes: await rezip(z, changes), changed };
    }
    return {
        LIM, unzip, readPart, readText, rezip, crc32, xtree, xesc, xun, attrsOf,
        a1, colName, nextName, kindOf, guess,
        xlsxRead, xlsxPatch, csvRead, csvPatch, pptxRead, pptxPatch,
    };
}
export const OFX: any = officeKit();
export function officeKitJs(): string {
    return "var OFX=(" + OFFICE_KIT_FN + ")();";
}
export const OFX_ERR: Record<string, string> = {
    size: "文件超过 20MB，不能在这里改",
    zip: "文件坏了，打不开",
    zip64: "文件太大（zip64），不能在这里改",
    encrypted: "文件有密码保护，不能在这里改",
    entries: "文件里的部件太多，不能在这里改",
    bomb: "文件解压后太大，不能在这里改",
    method: "文件的压缩方式不支持",
    xml: "文件内容格式不对，打不开",
    notxlsx: "这不是 xlsx 表格",
    notpptx: "这不是 pptx 演示文稿",
    nosheet: "没有这个工作表",
    cell: "格子地址不对（要像 B3 这样）",
    formula: "公式不对",
    number: "数字不对",
    long: "内容太长",
    array: "这个格子在数组公式里，改了会破坏公式，请在 Excel 里改",
    shared: "这个格子是一串共享公式的起点，改了会连带别的格子，请在 Excel 里改",
    tablehead: "这是套用表格格式的标题行，请在 Excel 里改",
    rowsnoref: "这个表格的写法不常见（行没有编号），不能在这里改",
    noedits: "没有要改的地方",
    toomany: "一次改太多了，请分几次",
    noslide: "没有这一页",
    noshape: "这一页没有这个文字框",
    notext: "这个形状里没有文字，不能改字",
    overlap: "改动互相冲突，请分开改",
};
