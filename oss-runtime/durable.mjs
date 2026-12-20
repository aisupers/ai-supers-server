// Durable Objects for Node: env.BOARD_WS_DO / BOARD_HUB / WS_AI_RUNNER are namespaces made here.
// One live instance per (class, name) in this process — same single-instance guarantee as Cloudflare.
//
// Storage of an instance:
//   ctx.storage.sql      → its own SQLite file  <dataDir>/do/<class>/<id>.sqlite   (each workspace = one file)
//   ctx.storage.get/put  → one shared SQLite file per class  <dataDir>/do/<class>.kv.sqlite  (values v8-serialised)
//   alarms               → the same shared file; re-armed when the server starts
// WebSockets: ctx.acceptWebSocket / getWebSockets / setWebSocketAutoResponse (the hibernation API) on top of
// cf-workers.mjs's WebSocketPair.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { serialize, deserialize } from "node:v8";

const blobIn = (v) => {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "bigint") return Number(v);
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v) && !(v instanceof Uint8Array)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return v;
};
const blobOut = (v) => (v instanceof Uint8Array ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : v);
const rowOut = (r) => { const o = {}; for (const k of Object.keys(r)) o[k] = blobOut(r[k]); return o; };

/** ctx.storage.sql: the DO SqlStorage API on node:sqlite */
class SqlStorage {
  constructor(file) { this.file = file; this._c = null; }
  conn() {
    if (!this._c) {
      this._c = new DatabaseSync(this.file);
      this._c.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;");
    }
    return this._c;
  }
  close() { try { this._c?.close(); } catch {} this._c = null; }
  exec(query, ...bindings) {
    const c = this.conn(), sql = String(query);
    // several statements and no parameters (schema scripts): run them all, nothing to hand back
    if (!bindings.length && /;\s*\S/.test(sql.replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*/g, ""))) {
      c.exec(sql);
      return cursor([], [], 0);
    }
    const st = c.prepare(sql);
    const params = bindings.map(blobIn);
    const cols = (() => { try { return st.columns().map((x) => x.name); } catch { return []; } })();
    if (cols.length) {
      const rows = st.all(...params).map(rowOut);
      return cursor(rows, cols, 0);
    }
    const r = st.run(...params);
    return cursor([], [], Number(r.changes || 0));
  }
  get databaseSize() {
    try { const c = this.conn(); return Number(c.prepare("PRAGMA page_count").get().page_count) * Number(c.prepare("PRAGMA page_size").get().page_size); } catch { return 0; }
  }
}
function cursor(rows, cols, written) {
  let i = 0;
  return {
    columnNames: cols,
    rowsRead: rows.length,
    rowsWritten: written,
    toArray() { const out = rows.slice(i); i = rows.length; return out; },
    one() { if (rows.length !== 1) throw new Error(`Expected exactly one result from SQL query, but got ${rows.length}.`); return rows[0]; },
    *raw() { for (; i < rows.length; i++) yield cols.map((c) => rows[i][c]); },
    next() { return i < rows.length ? { done: false, value: rows[i++] } : { done: true, value: undefined }; },
    [Symbol.iterator]() { return this; },
  };
}

/** One class's shared key/value + alarm file */
class KvFile {
  constructor(file) {
    this.c = new DatabaseSync(file);
    this.c.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;" +
      "CREATE TABLE IF NOT EXISTS kv (n TEXT NOT NULL, k TEXT NOT NULL, v BLOB, PRIMARY KEY (n, k)) WITHOUT ROWID;" +
      "CREATE TABLE IF NOT EXISTS alarms (n TEXT PRIMARY KEY, name TEXT, at INTEGER NOT NULL);");
    this.sGet = this.c.prepare("SELECT v FROM kv WHERE n = ? AND k = ?");
    this.sPut = this.c.prepare("INSERT INTO kv (n, k, v) VALUES (?, ?, ?) ON CONFLICT(n, k) DO UPDATE SET v = excluded.v");
    this.sDel = this.c.prepare("DELETE FROM kv WHERE n = ? AND k = ?");
  }
}

class Storage {
  constructor(ns, id) { this.ns = ns; this.id = id; this.n = id.toString(); this._sql = null; }
  get sql() {
    if (!this._sql) { mkdirSync(this.ns.sqlDir, { recursive: true }); this._sql = new SqlStorage(join(this.ns.sqlDir, this.n + ".sqlite")); }
    return this._sql;
  }
  get kv() { return this.ns.kv(); }
  transactionSync(fn) {
    const c = this.sql.conn(), sp = "t" + Math.random().toString(36).slice(2, 10);
    c.exec(`SAVEPOINT ${sp}`);
    try { const r = fn(); c.exec(`RELEASE ${sp}`); return r; }
    catch (e) { try { c.exec(`ROLLBACK TO ${sp}`); c.exec(`RELEASE ${sp}`); } catch {} throw e; }
  }
  async transaction(fn) { return fn(this); }
  async get(key) {
    if (Array.isArray(key)) { const m = new Map(); for (const k of key) { const v = await this.get(k); if (v !== undefined) m.set(k, v); } return m; }
    const r = this.kv.sGet.get(this.n, String(key));
    return r ? deserialize(Buffer.from(r.v)) : undefined;
  }
  async put(key, value) {
    if (key && typeof key === "object") { for (const [k, v] of Object.entries(key)) this.kv.sPut.run(this.n, k, serialize(v)); return; }
    this.kv.sPut.run(this.n, String(key), serialize(value));
  }
  async delete(key) {
    if (Array.isArray(key)) { let n = 0; for (const k of key) n += Number(this.kv.sDel.run(this.n, String(k)).changes); return n; }
    return Number(this.kv.sDel.run(this.n, String(key)).changes) > 0;
  }
  async list(o = {}) {
    const lim = o.limit ? Math.max(1, Number(o.limit)) : -1;
    const where = ["n = ?"], p = [this.n];
    if (o.prefix) { where.push("k >= ? AND k < ?"); p.push(o.prefix, o.prefix + "￿"); }
    if (o.start) { where.push("k >= ?"); p.push(o.start); }
    if (o.startAfter) { where.push("k > ?"); p.push(o.startAfter); }
    if (o.end) { where.push("k < ?"); p.push(o.end); }
    const rows = this.kv.c.prepare(`SELECT k, v FROM kv WHERE ${where.join(" AND ")} ORDER BY k ${o.reverse ? "DESC" : "ASC"} LIMIT ?`).all(...p, lim);
    return new Map(rows.map((r) => [r.k, deserialize(Buffer.from(r.v))]));
  }
  async deleteAll() {
    this.kv.c.prepare("DELETE FROM kv WHERE n = ?").run(this.n);
    await this.deleteAlarm();
    if (this._sql) this._sql.close();
    const f = join(this.ns.sqlDir, this.n + ".sqlite");
    for (const x of [f, f + "-wal", f + "-shm"]) rmSync(x, { force: true });
    this._sql = null;
  }
  async getAlarm() { const r = this.kv.c.prepare("SELECT at FROM alarms WHERE n = ?").get(this.n); return r ? Number(r.at) : null; }
  async setAlarm(t) {
    const at = t instanceof Date ? t.getTime() : Number(t);
    this.kv.c.prepare("INSERT INTO alarms (n, name, at) VALUES (?, ?, ?) ON CONFLICT(n) DO UPDATE SET at = excluded.at, name = excluded.name").run(this.n, this.id.name ?? null, at);
    this.ns.armAlarm(this.id, at);
  }
  async deleteAlarm() { this.kv.c.prepare("DELETE FROM alarms WHERE n = ?").run(this.n); this.ns.disarmAlarm(this.n); }
  async sync() {}
}

class State {
  constructor(ns, id) {
    this.ns = ns; this.id = id; this.storage = new Storage(ns, id);
    this._ready = Promise.resolve(); this._sockets = new Set(); this._auto = null;
  }
  blockConcurrencyWhile(fn) { const p = this._ready.then(() => fn()); this._ready = p.catch((e) => console.error("[do init]", e?.message || e)); return p; }
  waitUntil(p) { Promise.resolve(p).catch((e) => console.error("[do waitUntil]", e?.message || e)); }
  acceptWebSocket(ws, tags = []) {
    ws._tags = tags;
    ws._hib = {
      onMessage: (s, data) => {
        if (this._auto && data === this._auto.request) { try { s.send(this._auto.response); } catch {} return; }
        this.ns.call(this.id, "webSocketMessage", s, data);
      },
      onClose: (s, code, reason, wasClean) => { this._sockets.delete(s); this.ns.call(this.id, "webSocketClose", s, code, reason, wasClean); },
    };
    this._sockets.add(ws);
  }
  getWebSockets(tag) { return [...this._sockets].filter((s) => s.readyState === 1 && (!tag || (s._tags || []).includes(tag))); }
  getTags(ws) { return ws._tags || []; }
  setWebSocketAutoResponse(pair) { this._auto = pair || null; }
  getWebSocketAutoResponse() { return this._auto; }
  abort() {}
}

class Id {
  constructor(hex, name) { this.hex = hex; this.name = name; }
  toString() { return this.hex; }
  equals(o) { return !!o && String(o) === this.hex; }
}

export class Namespace {
  /** cls = the app's Durable Object class; env is read when an instance is first made (getEnv()) */
  constructor({ cls, className, dataDir, getEnv }) {
    this.cls = cls; this.className = className; this.getEnv = getEnv;
    this.dir = join(dataDir, "do"); this.sqlDir = join(this.dir, className);
    mkdirSync(this.dir, { recursive: true });
    this._kv = null; this.live = new Map(); this.timers = new Map();
  }
  kv() { if (!this._kv) this._kv = new KvFile(join(this.dir, this.className + ".kv.sqlite")); return this._kv; }
  idFromName(name) { return new Id(createHash("sha256").update(this.className + ":" + String(name)).digest("hex").slice(0, 32), String(name)); }
  idFromString(hex) { if (!/^[0-9a-f]{32}$/.test(String(hex))) throw new TypeError("Invalid Durable Object ID"); return new Id(String(hex)); }
  newUniqueId() { return new Id(createHash("sha256").update(crypto.randomUUID()).digest("hex").slice(0, 32)); }
  instance(id) {
    const n = id.toString();
    let x = this.live.get(n);
    if (!x) {
      const state = new State(this, id);
      const obj = new this.cls(state, this.getEnv());
      x = { state, obj };
      this.live.set(n, x);
    }
    return x;
  }
  async call(id, method, ...args) {
    const x = this.instance(id);
    await x.state._ready;
    if (typeof x.obj[method] !== "function") { if (method === "webSocketMessage" || method === "webSocketClose") return; throw new TypeError(`${this.className}.${method} is not a function`); }
    try { return await x.obj[method](...args); }
    catch (e) { if (method === "webSocketMessage" || method === "webSocketClose") { console.error(`[${this.className}.${method}]`, e?.message || e); return; } throw e; }
  }
  get(id) {
    const ns = this;
    const fetchFn = async (input, init) => {
      const req = input instanceof Request && !init ? input : new Request(input, init);
      return ns.call(id, "fetch", req);
    };
    return new Proxy({ id, name: id.name }, {
      get(t, prop) {
        if (prop in t) return t[prop];
        if (prop === "fetch") return fetchFn;
        if (prop === "then" || typeof prop === "symbol") return undefined;   // not a thenable
        return (...args) => ns.call(id, prop, ...args);
      },
    });
  }
  getByName(name) { return this.get(this.idFromName(name)); }
  // ---------- alarms ----------
  armAlarm(id, at) {
    const n = id.toString();
    this.disarmAlarm(n);
    const fire = async (attempt = 0) => {
      this.timers.delete(n);
      const r = this.kv().c.prepare("SELECT at FROM alarms WHERE n = ?").get(n);
      if (!r || Number(r.at) !== at) return;   // moved or cancelled meanwhile
      try {
        this.kv().c.prepare("DELETE FROM alarms WHERE n = ? AND at = ?").run(n, at);   // the handler may set the next one
        await this.call(id, "alarm", { retryCount: attempt, isRetry: attempt > 0 });
      } catch (e) {
        console.error(`[${this.className} alarm]`, e?.message || e);
        if (attempt < 5) {
          const again = Date.now() + 2000 * 2 ** attempt;
          this.kv().c.prepare("INSERT INTO alarms (n, name, at) VALUES (?, ?, ?) ON CONFLICT(n) DO NOTHING").run(n, id.name ?? null, again);
          const t2 = setTimeout(() => { at = again; fire(attempt + 1); }, again - Date.now()); t2.unref?.(); this.timers.set(n, t2);
        }
      }
    };
    // setTimeout tops out at ~24.8 days: wake up and look again
    const wait = Math.min(Math.max(0, at - Date.now()), 2 ** 31 - 1);
    const t = setTimeout(() => (Date.now() >= at ? fire() : this.armAlarm(id, at)), wait);
    t.unref?.();
    this.timers.set(n, t);
  }
  disarmAlarm(n) { const t = this.timers.get(n); if (t) clearTimeout(t); this.timers.delete(n); }
  /** on start-up: put back the alarms that were waiting when the server stopped */
  rearm() {
    if (!existsSync(join(this.dir, this.className + ".kv.sqlite"))) return 0;
    const rows = this.kv().c.prepare("SELECT n, name, at FROM alarms").all();
    for (const r of rows) this.armAlarm(new Id(r.n, r.name ?? undefined), Number(r.at));
    return rows.length;
  }
  /** how many SQLite files this namespace has (self-check) */
  files() { try { return readdirSync(this.sqlDir).filter((f) => f.endsWith(".sqlite")).length; } catch { return 0; } }
  close() { for (const t of this.timers.values()) clearTimeout(t); for (const x of this.live.values()) x.state.storage._sql?.close(); try { this._kv?.c.close(); } catch {} }
}
