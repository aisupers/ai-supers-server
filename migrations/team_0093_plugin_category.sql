ALTER TABLE board_plugin_shares ADD COLUMN category TEXT;
UPDATE board_plugin_shares SET category = 'other' WHERE category IS NULL;
CREATE INDEX IF NOT EXISTS idx_bps_cat ON board_plugin_shares(pub_status, category);
