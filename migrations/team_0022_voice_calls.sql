CREATE TABLE IF NOT EXISTS board_voice_calls (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id     INTEGER NOT NULL,
  channel       TEXT NOT NULL,
  model         TEXT NOT NULL,
  start_msg_id  INTEGER NOT NULL DEFAULT 0,
  started_at    INTEGER NOT NULL,
  ended_at      INTEGER,
  seconds       INTEGER,
  relays        INTEGER NOT NULL DEFAULT 0,
  transcript_msg_id INTEGER
);
CREATE INDEX IF NOT EXISTS idx_board_voice_calls_member_time ON board_voice_calls (member_id, started_at);
