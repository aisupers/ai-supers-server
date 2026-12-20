CREATE TABLE IF NOT EXISTS ws_ai_device (ai_member_id INTEGER PRIMARY KEY, device_id INTEGER NOT NULL, program TEXT NOT NULL, folder TEXT NOT NULL, by_id INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_wsaidev_dev ON ws_ai_device(device_id);
CREATE TABLE IF NOT EXISTS ws_ai_pending (ai_member_id INTEGER NOT NULL, msg_id INTEGER NOT NULL, channel TEXT NOT NULL, kind TEXT NOT NULL, device_id INTEGER NOT NULL, pushed_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 1, acked_at INTEGER, PRIMARY KEY (ai_member_id, msg_id));
CREATE INDEX IF NOT EXISTS ix_wsaipend_retry ON ws_ai_pending(acked_at, pushed_at);
CREATE INDEX IF NOT EXISTS ix_wsaipend_dev ON ws_ai_pending(device_id, acked_at);
CREATE TABLE IF NOT EXISTS ws_ai_runs (id INTEGER PRIMARY KEY AUTOINCREMENT, ai_member_id INTEGER NOT NULL, device_id INTEGER NOT NULL, msg_id INTEGER, ok INTEGER NOT NULL, ms INTEGER, ctx_pct INTEGER, err TEXT, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_wsairuns_ai ON ws_ai_runs(ai_member_id, created_at);
CREATE INDEX IF NOT EXISTS ix_wsairuns_dev ON ws_ai_runs(device_id, created_at);
CREATE TABLE IF NOT EXISTS ws_ai_cursor (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
