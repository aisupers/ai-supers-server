CREATE TABLE IF NOT EXISTS board_review_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL,
  t REAL NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  member_id INTEGER,
  author TEXT,
  created_at INTEGER NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_by TEXT,
  done_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_board_review_comments_rev ON board_review_comments(review_id, t);
ALTER TABLE board_reviews ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE board_reviews ADD COLUMN parent_id INTEGER;
