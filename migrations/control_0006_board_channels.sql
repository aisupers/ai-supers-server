CREATE TABLE IF NOT EXISTS board_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER
);
CREATE TABLE IF NOT EXISTS board_config (k TEXT PRIMARY KEY, v TEXT);
ALTER TABLE board_messages ADD COLUMN channel TEXT NOT NULL DEFAULT 'main';
ALTER TABLE board_messages ADD COLUMN member_id INTEGER;
ALTER TABLE board_messages ADD COLUMN author TEXT;
ALTER TABLE board_messages ADD COLUMN status TEXT;
CREATE INDEX IF NOT EXISTS idx_board_channel ON board_messages(channel, id);
