// env.FILES for the server edition: the slice of Cloudflare's R2 API the app uses, on a local folder.
//   put(key, body, { httpMetadata }) / get(key) / head(key) / delete(key)
// Each object is a file under <root>/<key>; its content type / custom metadata is <root>.meta/<key>.json — a folder of its
// own, so no object key can land on another object's metadata (security review P2-3). A bad key reads as "not there".
import { mkdirSync, readFileSync, writeFileSync, rmSync, statSync, createReadStream, renameSync, readdirSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { Readable } from "node:stream";

export class LocalBucket {
  constructor(root) { this.root = resolve(root); this.metaRoot = this.root + ".meta"; mkdirSync(this.root, { recursive: true }); }
  /** where an object's metadata lives (p = an already checked _path) */
  _meta(p) { return this.metaRoot + p.slice(this.root.length) + ".json"; }
  _path(key) {
    const k = String(key);
    if (!k || k.includes("\0") || k.split("/").some((p) => p === ".." || p === ".")) throw new Error("bad object key");
    const p = resolve(this.root, k);
    if (!p.startsWith(this.root + sep)) throw new Error("bad object key");
    return p;
  }
  async put(key, value, opts = {}) {
    const p = this._path(key);
    let buf;
    if (value == null) buf = Buffer.alloc(0);
    else if (typeof value === "string") buf = Buffer.from(value);
    else if (value instanceof ArrayBuffer) buf = Buffer.from(value);
    else if (ArrayBuffer.isView(value)) buf = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    else if (typeof value.getReader === "function") buf = Buffer.from(await new Response(value).arrayBuffer());
    else if (typeof value.arrayBuffer === "function") buf = Buffer.from(await value.arrayBuffer());
    else throw new TypeError("unsupported body for put()");
    mkdirSync(dirname(p), { recursive: true });
    const tmp = p + ".tmp-" + process.pid;
    writeFileSync(tmp, buf);
    renameSync(tmp, p);
    const httpMetadata = opts.httpMetadata || {};
    mkdirSync(dirname(this._meta(p)), { recursive: true });
    writeFileSync(this._meta(p), JSON.stringify({ httpMetadata, customMetadata: opts.customMetadata || {} }));
    return this._object(key, p, buf.length);
  }
  _object(key, p, size) {
    let m = {};
    try { m = JSON.parse(readFileSync(this._meta(p), "utf8")); } catch {}
    const st = statSync(p);
    if (!st.isFile()) throw new Error("not an object");
    return { key, size: size ?? st.size, uploaded: st.mtime, httpMetadata: m.httpMetadata || {}, customMetadata: m.customMetadata || {}, etag: String(st.mtimeMs), httpEtag: `"${st.mtimeMs}"` };
  }
  async head(key) {
    try { return this._object(key, this._path(key)); } catch { return null; }
  }
  // opts.range: like R2 — a Headers with "range: bytes=a-b" (or {offset, length} / {suffix}); the answer then carries range {offset, length}
  // (the App's player needs partial reads for audio / video; iPhones won't play or seek without them)
  async get(key, opts = {}) {
    let p, o;
    try { p = this._path(key); o = this._object(key, p); } catch { return null; }   // bad key (e.g. a NUL byte) = not there (security review P2-4)
    let range = null;
    const r = opts && opts.range;
    if (r && o.size > 0) {
      let off = null, len = null;
      const h = typeof r.get === "function" ? r.get("range") : null;
      const m = h ? /^bytes=(\d*)-(\d*)$/.exec(String(h).trim()) : null;
      if (m && (m[1] || m[2])) { if (m[1]) { off = Number(m[1]); len = (m[2] ? Math.min(o.size - 1, Number(m[2])) : o.size - 1) - off + 1; } else { len = Math.min(o.size, Number(m[2])); off = o.size - len; } }
      else if (!h && typeof r === "object") { if (r.suffix != null) { len = Math.min(o.size, Number(r.suffix)); off = o.size - len; } else { off = Number(r.offset || 0); len = r.length != null ? Math.min(Number(r.length), o.size - off) : o.size - off; } }
      if (off != null && len > 0 && off >= 0 && off < o.size) range = { offset: off, length: len };
    }
    const body = Readable.toWeb(range ? createReadStream(p, { start: range.offset, end: range.offset + range.length - 1 }) : createReadStream(p));
    return {
      ...o, body, ...(range ? { range } : {}),
      async arrayBuffer() { const b = readFileSync(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
      async text() { return readFileSync(p, "utf8"); },
      async json() { return JSON.parse(readFileSync(p, "utf8")); },
      writeHttpMetadata(h) { if (o.httpMetadata.contentType) h.set("content-type", o.httpMetadata.contentType); },
    };
  }
  // list({ prefix, cursor, limit, delimiter }) like R2: keys in order; cursor = the last key handed out
  async list(opts = {}) {
    const prefix = String(opts.prefix || ""), limit = Math.max(1, Math.min(1000, Number(opts.limit) || 1000)), after = opts.cursor ? String(opts.cursor) : "";
    const keys = [];
    const walk = (dir, rel) => {
      let ents = [];
      try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        const k = rel ? rel + "/" + e.name : e.name;
        if (e.isDirectory()) { if (prefix.startsWith(k + "/") || k.startsWith(prefix) || (k + "/").startsWith(prefix)) walk(dir + sep + e.name, k); continue; }
        if (/\.tmp-\d+$/.test(e.name)) continue;
        if (k.startsWith(prefix)) keys.push(k);
      }
    };
    walk(this.root, "");
    keys.sort();
    const from = after ? keys.findIndex((k) => k > after) : 0;
    const page = from < 0 ? [] : keys.slice(from, from + limit);
    const objects = page.map((k) => this._object(k, this._path(k)));
    const truncated = from >= 0 && from + limit < keys.length;
    let delimitedPrefixes = [];
    if (opts.delimiter) {
      const set = new Set(), objs = [];
      for (const o of objects) { const rest = o.key.slice(prefix.length), i = rest.indexOf(opts.delimiter); if (i >= 0) set.add(prefix + rest.slice(0, i + 1)); else objs.push(o); }
      delimitedPrefixes = [...set];
      return { objects: objs, delimitedPrefixes, truncated, cursor: truncated ? page[page.length - 1] : undefined };
    }
    return { objects, delimitedPrefixes, truncated, cursor: truncated ? page[page.length - 1] : undefined };
  }
  async delete(keys) {
    for (const k of Array.isArray(keys) ? keys : [keys]) {
      let p;
      try { p = this._path(k); } catch { continue; }
      rmSync(p, { force: true }); rmSync(this._meta(p), { force: true });
    }
  }
}
