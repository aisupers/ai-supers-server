// env.CONTROL_DB tables. A new database gets control-schema.sql (the tables the app uses, as they stand after the
// migrations named in its "-- baseline:" lines), then every migration newer than that runs once, in name order —
// the same bookkeeping table (d1_migrations) as wrangler. Add-only: nothing here drops or rewrites data.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MIG_RE = /^team_\d+.*\.sql$/;

export function migrationFiles(root) {
  for (const d of [join(root, "migrations"), join(root, "drizzle")]) {
    if (!existsSync(d)) continue;
    const names = readdirSync(d).filter((f) => MIG_RE.test(f)).sort();
    if (names.length) return names.map((name) => ({ name, file: join(d, name) }));
  }
  return [];
}

export function bootstrapControlDb(d1, schemaFile, root) {
  const c = d1.conn();
  c.exec("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)");
  const tables = c.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT IN ('d1_migrations', 'sqlite_sequence')").get().n;
  let created = false;
  if (!tables) {
    const sql = readFileSync(schemaFile, "utf8");
    const baseline = [...sql.matchAll(/^-- baseline: (.+)$/gm)].flatMap((m) => m[1].trim().split(/\s+/));
    c.exec("BEGIN IMMEDIATE");
    try {
      c.exec(sql);
      const ins = c.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES (?)");
      for (const n of baseline) ins.run(n);
      c.exec("COMMIT");
    } catch (e) { try { c.exec("ROLLBACK"); } catch {} throw new Error("making the base tables failed: " + e.message); }
    created = true;
  }
  const done = new Set(c.prepare("SELECT name FROM d1_migrations").all().map((r) => r.name));
  const applied = [];
  for (const m of migrationFiles(root)) {
    if (done.has(m.name)) continue;
    c.exec("BEGIN IMMEDIATE");
    try {
      c.exec(readFileSync(m.file, "utf8"));
      c.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(m.name);
      c.exec("COMMIT");
    } catch (e) {
      try { c.exec("ROLLBACK"); } catch {}
      throw new Error(`table update ${m.name} failed: ${e.message}`);
    }
    applied.push(m.name);
  }
  return { created, applied };
}
