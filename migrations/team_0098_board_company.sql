CREATE TABLE IF NOT EXISTS ws_co_companies (id TEXT PRIMARY KEY, owner_member INTEGER NOT NULL, name TEXT NOT NULL, info TEXT NOT NULL DEFAULT '{}', steps TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE INDEX IF NOT EXISTS ix_wsco_owner ON ws_co_companies(owner_member, deleted_at, updated_at);
CREATE TABLE IF NOT EXISTS ws_co_deadlines (id TEXT PRIMARY KEY, owner_member INTEGER NOT NULL, company_id TEXT NOT NULL, title TEXT NOT NULL, due_day TEXT NOT NULL, yearly INTEGER NOT NULL DEFAULT 0, note TEXT, done_at INTEGER, rem_ids TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_wsco_dl_owner ON ws_co_deadlines(owner_member, company_id, due_day);
CREATE TABLE IF NOT EXISTS ws_co_docs (id TEXT PRIMARY KEY, owner_member INTEGER NOT NULL, company_id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '', r2_key TEXT NOT NULL, bytes INTEGER NOT NULL, mime TEXT NOT NULL, created_by INTEGER, created_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE INDEX IF NOT EXISTS ix_wsco_docs_owner ON ws_co_docs(owner_member, company_id, deleted_at);
CREATE TABLE IF NOT EXISTS ws_co_settings (owner_member INTEGER PRIMARY KEY, delegates TEXT NOT NULL DEFAULT '[]', remind_channel TEXT, updated_at INTEGER NOT NULL);
