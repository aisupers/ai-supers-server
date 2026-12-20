CREATE TABLE IF NOT EXISTS security_alerts (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  at            INTEGER NOT NULL,
  rule          TEXT NOT NULL,
  severity      TEXT NOT NULL,
  tenant_id     TEXT,
  dedup_key     TEXT NOT NULL,
  title         TEXT NOT NULL,
  body          TEXT NOT NULL,
  evidence_json TEXT,
  repeat_count  INTEGER NOT NULL DEFAULT 1,
  notified_json TEXT,
  ack_by        TEXT,
  ack_at        INTEGER,
  verdict       TEXT
);
CREATE INDEX IF NOT EXISTS idx_sec_alerts_dedup ON security_alerts (dedup_key, at);
CREATE INDEX IF NOT EXISTS idx_sec_alerts_at    ON security_alerts (at);
CREATE INDEX IF NOT EXISTS idx_sec_alerts_rule  ON security_alerts (rule, at);
CREATE TABLE IF NOT EXISTS monitor_heartbeat (
  name      TEXT PRIMARY KEY,
  at        INTEGER NOT NULL,
  note      TEXT
);
