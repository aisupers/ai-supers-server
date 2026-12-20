CREATE TABLE IF NOT EXISTS board_workspaces (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  owner_open_id TEXT NOT NULL,
  owner_email TEXT,
  database_id TEXT,
  status TEXT NOT NULL DEFAULT 'provisioning',
  error TEXT,
  invited_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_workspaces_owner ON board_workspaces(owner_open_id);
CREATE TABLE IF NOT EXISTS board_accounts (
  platform_open_id TEXT PRIMARY KEY,
  email TEXT,
  workspace_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);
CREATE TABLE IF NOT EXISTS board_invites (
  code TEXT PRIMARY KEY,
  workspace_id INTEGER NOT NULL,
  used_by_open_id TEXT,
  used_by_email TEXT,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_invites_ws ON board_invites(workspace_id);
CREATE TABLE IF NOT EXISTS board_sso_nonces (
  jti TEXT PRIMARY KEY,
  exp INTEGER NOT NULL
);
