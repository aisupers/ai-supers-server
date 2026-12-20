CREATE TABLE IF NOT EXISTS board_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ws INTEGER,
  member_id INTEGER NOT NULL,
  member_name TEXT,
  email TEXT,
  text TEXT NOT NULL,
  files TEXT,
  meta TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  reply TEXT,
  replied_by TEXT,
  replied_at INTEGER,
  seen_at INTEGER,
  todo_id INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_feedback_who ON board_feedback(ws, member_id, id);
CREATE INDEX IF NOT EXISTS idx_board_feedback_status ON board_feedback(status, id);
