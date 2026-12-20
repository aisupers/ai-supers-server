ALTER TABLE board_plugin_shares ADD COLUMN report_alert_at INTEGER;
UPDATE board_plugin_shares SET pub_version = NULL WHERE pub_version IS NOT NULL AND listed_at IS NULL;
UPDATE board_plugins SET status = 'removed', updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE src_share IS NOT NULL AND status = 'active' AND EXISTS (SELECT 1 FROM board_plugins o WHERE o.src_share = board_plugins.src_share AND o.owner_ws = board_plugins.owner_ws AND o.status = 'active' AND (o.created_at < board_plugins.created_at OR (o.created_at = board_plugins.created_at AND o.id < board_plugins.id)));
CREATE UNIQUE INDEX IF NOT EXISTS idx_board_plugins_src_one ON board_plugins(src_share, owner_ws) WHERE src_share IS NOT NULL AND status = 'active';
