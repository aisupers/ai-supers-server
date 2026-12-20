CREATE TABLE IF NOT EXISTS oss_pings (
  instance_id TEXT NOT NULL,
  day TEXT NOT NULL,
  version TEXT NOT NULL,
  humans INTEGER NOT NULL DEFAULT 0,
  ais INTEGER NOT NULL DEFAULT 0,
  msgs INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  PRIMARY KEY (instance_id, day)
);
CREATE INDEX IF NOT EXISTS idx_oss_pings_day ON oss_pings(day);
