ALTER TABLE board_workspaces ADD COLUMN free_until INTEGER;
ALTER TABLE board_workspaces ADD COLUMN keep_free_at INTEGER;
ALTER TABLE board_workspaces ADD COLUMN keep_free_by TEXT;
ALTER TABLE board_workspaces ADD COLUMN keep_free_note TEXT;
ALTER TABLE board_workspaces ADD COLUMN trial_warn7_at INTEGER;
ALTER TABLE board_workspaces ADD COLUMN trial_end_mail_at INTEGER;
UPDATE board_workspaces SET free_until = (CAST(strftime('%s','now') AS INTEGER) + 30 * 86400) * 1000
  WHERE tenant_id IS NULL AND (plan IS NULL OR plan = 'free') AND free_until IS NULL;
