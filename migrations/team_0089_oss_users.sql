CREATE TABLE IF NOT EXISTS oss_join_used (
  token_id TEXT PRIMARY KEY,
  used_at INTEGER NOT NULL,
  member_id INTEGER,
  ws INTEGER
);
CREATE TABLE IF NOT EXISTS oss_paid_members (
  ws INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  license_id TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  removed_at INTEGER,
  PRIMARY KEY (ws, member_id)
);
CREATE INDEX IF NOT EXISTS idx_oss_paid_license ON oss_paid_members(license_id);
CREATE INDEX IF NOT EXISTS idx_oss_paid_email ON oss_paid_members(email);
