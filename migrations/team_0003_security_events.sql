CREATE TABLE IF NOT EXISTS security_events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  at            INTEGER NOT NULL,
  tenant_id     TEXT,
  kind          TEXT NOT NULL,
  severity_hint TEXT,
  actor_type    TEXT,
  actor_id      TEXT,
  actor_label   TEXT,
  ip            TEXT,
  country       TEXT,
  ua_hash       TEXT,
  target        TEXT,
  detail_json   TEXT,
  request_id    TEXT
);
CREATE INDEX IF NOT EXISTS idx_sec_events_kind_at ON security_events (kind, at);
CREATE INDEX IF NOT EXISTS idx_sec_events_ip_at   ON security_events (ip, at);
