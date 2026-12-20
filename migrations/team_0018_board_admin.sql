CREATE TABLE IF NOT EXISTS board_admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  uid INTEGER NOT NULL,
  email TEXT NOT NULL,
  ip TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS board_admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  uid INTEGER NOT NULL,
  email TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_board_admin_audit_at ON board_admin_audit (at);
ALTER TABLE board_workspaces ADD COLUMN plan TEXT NOT NULL DEFAULT 'free';
ALTER TABLE board_workspaces ADD COLUMN frozen_at INTEGER;
