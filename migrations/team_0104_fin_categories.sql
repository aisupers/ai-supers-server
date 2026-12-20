CREATE TABLE IF NOT EXISTS ws_fin_cats (
  owner_member INTEGER NOT NULL,
  k TEXT NOT NULL,
  parent TEXT NOT NULL DEFAULT '',
  zh TEXT NOT NULL,
  en TEXT NOT NULL,
  owner_default TEXT NOT NULL DEFAULT '',
  tax_line TEXT NOT NULL DEFAULT '',
  income INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (owner_member, k)
);
ALTER TABLE ws_fin_txn_rules ADD COLUMN merchant TEXT NOT NULL DEFAULT '';
ALTER TABLE ws_fin_txn_rules ADD COLUMN sub TEXT NOT NULL DEFAULT '';
ALTER TABLE ws_fin_txn_rules ADD COLUMN owner_kind TEXT NOT NULL DEFAULT '';
ALTER TABLE ws_fin_txn_rules ADD COLUMN confidence REAL NOT NULL DEFAULT 1;
ALTER TABLE ws_fin_txn_rules ADD COLUMN rule_src TEXT NOT NULL DEFAULT 'user';
ALTER TABLE ws_fin_txn_rules ADD COLUMN hits INTEGER NOT NULL DEFAULT 0;
ALTER TABLE ws_fin_txns ADD COLUMN merchant TEXT NOT NULL DEFAULT '';
ALTER TABLE ws_fin_txns ADD COLUMN sub TEXT NOT NULL DEFAULT '';
ALTER TABLE ws_fin_txns ADD COLUMN owner_kind TEXT NOT NULL DEFAULT '';
ALTER TABLE ws_fin_txns ADD COLUMN confidence REAL;
ALTER TABLE ws_fin_txns ADD COLUMN confirmed_by TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS ix_wsfin_t_review ON ws_fin_txns(owner_member, deleted_at, confirmed_by, confidence);
