// From the open-source team-chat shell (oss-ai-team-chat server/d1.mjs). Used here for env.CONTROL_DB.
// env.DB for the server edition: the slice of Cloudflare's D1 API the app uses, on top of SQLite (node:sqlite).
//   db.prepare(sql).bind(...).first(col?) / .all() / .run() / .raw()
//   db.batch([stmts])   — all or nothing, like D1
//   db.exec(sql)
// The connection can be closed and reopened (restoring a backup) without the app noticing.
import { DatabaseSync } from "node:sqlite";

// D1 accepts booleans and ArrayBuffers; node:sqlite wants numbers and Uint8Arrays.
const param = (v) => {
  if (v === undefined) throw new TypeError("D1_TYPE_ERROR: undefined is not a valid value (use null)");
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v) && !(v instanceof Uint8Array)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return v;
};
const meta = (changes = 0, last = 0, t0 = performance.now()) => ({ changes: Number(changes), last_row_id: Number(last), duration: performance.now() - t0, rows_read: 0, rows_written: Number(changes), changed_db: changes > 0, size_after: 0 });

class Statement {
  constructor(db, sql, params = []) { this.db = db; this.sql = sql; this.params = params; }
  bind(...params) { return new Statement(this.db, this.sql, params.map(param)); }
  _stmt() { return this.db.conn().prepare(this.sql); }
  async first(col) {
    const row = this._stmt().get(...this.params);
    if (!row) return null;
    if (col === undefined) return { ...row };
    if (!(col in row)) throw new Error(`D1_COLUMN_NOTFOUND: Column not found (${col})`);
    return row[col];
  }
  async all() {
    const t0 = performance.now();
    const results = this._stmt().all(...this.params).map((r) => ({ ...r }));
    return { success: true, results, meta: meta(0, 0, t0) };
  }
  async run() { return this._runSync(); }
  _runSync() {
    const t0 = performance.now();
    const s = this._stmt();
    // statements with RETURNING (or a SELECT passed to run) still hand rows back, like D1
    if (/\breturning\b/i.test(this.sql) || /^\s*select\b/i.test(this.sql)) {
      const results = s.all(...this.params).map((r) => ({ ...r }));
      return { success: true, results, meta: meta(0, 0, t0) };
    }
    const r = s.run(...this.params);
    return { success: true, results: [], meta: meta(r.changes, r.lastInsertRowid, t0) };
  }
  async raw(opts = {}) {
    const s = this._stmt();
    const rows = s.all(...this.params);
    const out = rows.map((r) => Object.values(r));
    if (opts.columnNames) out.unshift(s.columns().map((c) => c.name));
    return out;
  }
}

export class D1 {
  constructor(file) { this.file = file; this.open(); }
  open() {
    this._conn = new DatabaseSync(this.file);
    this._conn.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = OFF; PRAGMA synchronous = NORMAL;");
  }
  close() { try { this._conn?.close(); } catch {} this._conn = null; }
  conn() { if (!this._conn) throw new Error("database is closed (restoring a backup?)"); return this._conn; }
  prepare(sql) { return new Statement(this, sql); }
  async batch(stmts) {
    const c = this.conn();
    c.exec("BEGIN IMMEDIATE");
    try {
      const out = stmts.map((s) => s._runSync());
      c.exec("COMMIT");
      return out;
    } catch (e) {
      try { c.exec("ROLLBACK"); } catch {}
      throw e;
    }
  }
  async exec(sql) { this.conn().exec(sql); return { count: 1, duration: 0 }; }
  async dump() { throw new Error("dump() is not supported; copy the file under /data instead"); }
  withSession() { return this; }
  /** Consistent copy of the live database (safe while the app runs). */
  backupTo(target) { this.conn().prepare("VACUUM INTO ?").run(target); }
}
