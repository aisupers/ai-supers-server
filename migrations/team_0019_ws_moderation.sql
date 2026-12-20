CREATE TABLE IF NOT EXISTS ws_moderation (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  at           INTEGER NOT NULL,
  ws           INTEGER NOT NULL,
  source       TEXT NOT NULL,
  msg_id       INTEGER,
  channel      TEXT,
  member_id    INTEGER,
  author       TEXT,
  category     TEXT NOT NULL,
  confidence   TEXT NOT NULL,
  rules        TEXT,
  lg_cats      TEXT,
  reason       TEXT,
  content      TEXT,
  context_json TEXT,
  action       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ws_moderation_at ON ws_moderation (at);
CREATE INDEX IF NOT EXISTS idx_ws_moderation_ws_cat_at ON ws_moderation (ws, category, at);
