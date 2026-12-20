ALTER TABLE ws_plugin_installs ADD COLUMN settings_json TEXT;
CREATE TABLE IF NOT EXISTS ws_app_skills (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_member INTEGER NOT NULL, by_member INTEGER, name TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, shared INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_ws_app_skills_owner ON ws_app_skills(owner_member, deleted_at);
CREATE INDEX IF NOT EXISTS idx_ws_app_skills_shared ON ws_app_skills(shared, deleted_at);
