CREATE TABLE IF NOT EXISTS board_topic_cands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  platform TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'hot_term',
  url TEXT,
  url_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  account TEXT,
  account_url TEXT,
  views INTEGER,
  likes INTEGER,
  comments INTEGER,
  posted_at INTEGER,
  fetched_at INTEGER NOT NULL,
  src TEXT NOT NULL DEFAULT 'worker',
  score INTEGER,
  score_fit INTEGER,
  score_angle INTEGER,
  score_heat INTEGER,
  reason TEXT,
  breakdown TEXT,
  topic_id INTEGER,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_board_topic_cands_hash ON board_topic_cands(url_hash);
CREATE INDEX IF NOT EXISTS idx_board_topic_cands_st ON board_topic_cands(status, fetched_at);
CREATE INDEX IF NOT EXISTS idx_board_topic_cands_at ON board_topic_cands(fetched_at);
