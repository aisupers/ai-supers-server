ALTER TABLE board_workspaces ADD COLUMN plan_by TEXT;
ALTER TABLE board_workspaces ADD COLUMN plan_changed_at INTEGER;
ALTER TABLE board_workspaces ADD COLUMN plan_down_at INTEGER;
ALTER TABLE board_workspaces ADD COLUMN keep_warned_at INTEGER;
