CREATE TABLE IF NOT EXISTS board_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL,
  from_id INTEGER NOT NULL,
  to_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  msg_id INTEGER,
  created_at INTEGER NOT NULL,
  answered_at INTEGER,
  ended_at INTEGER,
  from_sid TEXT, from_track TEXT,
  to_sid TEXT, to_track TEXT,
  stats TEXT
);
CREATE INDEX IF NOT EXISTS idx_board_calls_from ON board_calls(from_id, status);
CREATE INDEX IF NOT EXISTS idx_board_calls_to ON board_calls(to_id, status);
