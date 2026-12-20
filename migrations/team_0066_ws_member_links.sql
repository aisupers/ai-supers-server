CREATE TABLE IF NOT EXISTS ws_member_links (
  platform_open_id TEXT NOT NULL,
  email TEXT NOT NULL,
  workspace_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER,
  PRIMARY KEY (platform_open_id, workspace_id)
);
CREATE INDEX IF NOT EXISTS idx_ws_member_links_email ON ws_member_links(email);
CREATE INDEX IF NOT EXISTS idx_ws_member_links_ws ON ws_member_links(workspace_id, member_id);
