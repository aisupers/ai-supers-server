CREATE TABLE IF NOT EXISTS doc_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id INTEGER,
  folder_id INTEGER,
  member_id INTEGER,
  action TEXT NOT NULL,
  detail TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_doc_events_doc ON doc_events(doc_id, at);
CREATE INDEX IF NOT EXISTS idx_doc_events_member ON doc_events(member_id, action, at);
