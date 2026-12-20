CREATE TABLE IF NOT EXISTS board_blocks (member_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (member_id, blocked_id));
CREATE INDEX IF NOT EXISTS idx_board_blocks_blocked ON board_blocks(blocked_id, member_id);
