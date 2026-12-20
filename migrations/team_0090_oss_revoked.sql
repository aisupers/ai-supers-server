CREATE TABLE IF NOT EXISTS oss_revoked_licenses (
  license_id TEXT PRIMARY KEY,
  revoked_at INTEGER NOT NULL
);
