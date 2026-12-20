ALTER TABLE board_messages ADD COLUMN conv_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_board_messages_conv ON board_messages(channel, conv_id, id) WHERE conv_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS board_convs (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, ai_id INTEGER NOT NULL, title TEXT NOT NULL, temp INTEGER NOT NULL DEFAULT 0, archived_at INTEGER, created_by INTEGER NOT NULL, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_board_convs_ch ON board_convs(channel, archived_at, last_at);
