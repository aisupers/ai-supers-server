CREATE TABLE IF NOT EXISTS board_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  pinned INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_created ON board_messages(created_at);
ALTER TABLE board_messages ADD COLUMN attachments TEXT;
