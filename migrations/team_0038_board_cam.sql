CREATE TABLE IF NOT EXISTS board_cam_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, scope TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, label TEXT, created_at INTEGER NOT NULL, last_seen_at INTEGER, revoked_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_board_cam_tokens_member ON board_cam_tokens(member_id, revoked_at);
CREATE TABLE IF NOT EXISTS board_cam_pairs (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, scope TEXT NOT NULL, label TEXT, code_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_board_cam_pairs_member ON board_cam_pairs(member_id, used_at);
CREATE TABLE IF NOT EXISTS board_cam_files (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, token_id INTEGER, r2_key TEXT NOT NULL UNIQUE, upload_id TEXT, name TEXT NOT NULL, ext TEXT NOT NULL, shot_date TEXT NOT NULL, size INTEGER NOT NULL, duration_sec INTEGER, script_title TEXT, script_key TEXT, status TEXT NOT NULL DEFAULT 'uploading', created_at INTEGER NOT NULL, done_at INTEGER, local_path TEXT, local_synced_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_board_cam_files_date ON board_cam_files(status, shot_date, id);
CREATE INDEX IF NOT EXISTS idx_board_cam_files_local ON board_cam_files(status, local_synced_at);
