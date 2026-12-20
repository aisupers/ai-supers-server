CREATE TABLE IF NOT EXISTS board_review_trash (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  channel TEXT NOT NULL,
  title TEXT NOT NULL,
  version INTEGER,
  was_status TEXT,
  reason TEXT NOT NULL,
  approved_id INTEGER,
  row_json TEXT NOT NULL,
  comments_json TEXT,
  files_json TEXT NOT NULL,
  bytes INTEGER NOT NULL DEFAULT 0,
  by_member INTEGER,
  by_name TEXT,
  created_at INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'trash',
  done_at INTEGER,
  done_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_board_review_trash_st ON board_review_trash(state, created_at);
CREATE INDEX IF NOT EXISTS idx_board_review_trash_rid ON board_review_trash(review_id, state);
CREATE INDEX IF NOT EXISTS idx_board_reviews_title ON board_reviews(channel, title, id);
