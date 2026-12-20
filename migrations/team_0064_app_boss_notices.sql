CREATE TABLE IF NOT EXISTS app_boss_notices (k TEXT PRIMARY KEY, kind TEXT NOT NULL, day TEXT NOT NULL, ws INTEGER, line TEXT NOT NULL, line_en TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_app_boss_notices_day ON app_boss_notices(kind, day);
CREATE INDEX IF NOT EXISTS idx_app_boss_notices_pending ON app_boss_notices(sent, kind);
