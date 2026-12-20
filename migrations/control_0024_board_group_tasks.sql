ALTER TABLE board_todos ADD COLUMN channel TEXT;
ALTER TABLE board_todos ADD COLUMN estimate TEXT;
ALTER TABLE board_todos ADD COLUMN done_by INTEGER;
ALTER TABLE board_todos ADD COLUMN reminded_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_board_todos_channel ON board_todos(channel, status);
