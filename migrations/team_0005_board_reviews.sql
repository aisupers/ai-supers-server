CREATE TABLE IF NOT EXISTS board_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel TEXT NOT NULL,
  file_id TEXT NOT NULL,
  file_name TEXT,
  title TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT '1080',
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  submitted_by INTEGER,
  submitted_name TEXT,
  created_at INTEGER NOT NULL,
  decided_by INTEGER,
  decided_name TEXT,
  decided_note TEXT,
  decided_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_board_reviews_status ON board_reviews(status, id);
