CREATE TABLE IF NOT EXISTS release_week (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cand_id TEXT NOT NULL UNIQUE,
  commit_sha TEXT,
  prod_id TEXT,
  checklist TEXT,
  status TEXT NOT NULL DEFAULT 'candidate',
  created_at INTEGER NOT NULL,
  approved_by TEXT, approved_at INTEGER,
  urgent INTEGER NOT NULL DEFAULT 0, reason TEXT, note TEXT,
  done_at INTEGER, result TEXT
);
CREATE INDEX IF NOT EXISTS release_week_status ON release_week(status, id);
