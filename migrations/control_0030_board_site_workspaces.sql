ALTER TABLE board_workspaces ADD COLUMN tenant_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS uq_board_workspaces_tenant ON board_workspaces(tenant_id) WHERE tenant_id IS NOT NULL AND status IN ('provisioning','active');
CREATE TABLE IF NOT EXISTS board_site_members (
  tenant_id TEXT NOT NULL,
  open_id TEXT NOT NULL,
  workspace_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  role TEXT,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER,
  PRIMARY KEY (tenant_id, open_id)
);
