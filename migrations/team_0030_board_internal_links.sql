CREATE TABLE IF NOT EXISTS board_internal_links (
  platform_open_id TEXT NOT NULL,
  email TEXT NOT NULL,
  member_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER,
  PRIMARY KEY (platform_open_id, member_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_board_internal_links_email ON board_internal_links(email);
