CREATE TABLE IF NOT EXISTS board_chat_pins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL DEFAULT 0,
  by_member INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  removed_at INTEGER,
  removed_by INTEGER
);
CREATE INDEX IF NOT EXISTS idx_board_chat_pins_ch ON board_chat_pins(channel, removed_at);
