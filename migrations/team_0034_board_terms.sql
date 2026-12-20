CREATE TABLE IF NOT EXISTS board_terms_accepts (
  ws INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  version TEXT NOT NULL,
  name TEXT,
  email TEXT,
  at INTEGER NOT NULL,
  ip TEXT,
  ua TEXT,
  PRIMARY KEY (ws, member_id, version)
) WITHOUT ROWID;
