export const WS_COVER_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_cover_jobs (id TEXT PRIMARY KEY, owner_member INTEGER NOT NULL, created_by INTEGER NOT NULL, style TEXT NOT NULL, title1 TEXT NOT NULL DEFAULT '', title2 TEXT NOT NULL DEFAULT '', title3 TEXT NOT NULL DEFAULT '', tag TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft', base_h TEXT, base_v TEXT, outs TEXT, vendor TEXT, err TEXT, review_id INTEGER, review_channel TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS ix_wscover_owner ON ws_cover_jobs(owner_member, deleted_at, updated_at)",
    "CREATE INDEX IF NOT EXISTS ix_wscover_by ON ws_cover_jobs(created_by, updated_at)",
    "ALTER TABLE board_reviews ADD COLUMN images TEXT",
].join(";\n") + ";";
