ALTER TABLE ws_fin_txns ADD COLUMN category TEXT NOT NULL DEFAULT 'uncat';
ALTER TABLE ws_fin_txns ADD COLUMN cat_src TEXT NOT NULL DEFAULT 'none';
ALTER TABLE ws_fin_txns ADD COLUMN src TEXT NOT NULL DEFAULT 'mercury';
ALTER TABLE ws_fin_txns ADD COLUMN note TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS ix_wsfin_t_cat ON ws_fin_txns(owner_member, deleted_at, category, day);
CREATE TABLE IF NOT EXISTS ws_fin_txn_rules (owner_member INTEGER NOT NULL, party_key TEXT NOT NULL, category TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (owner_member, party_key));
CREATE TABLE IF NOT EXISTS fin_plaid_items (item_id TEXT PRIMARY KEY, owner_member INTEGER NOT NULL, institution TEXT NOT NULL DEFAULT '', enc_token TEXT NOT NULL, cursor TEXT, env TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ok', err TEXT, accounts TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, synced_at INTEGER, removed_at INTEGER);
CREATE INDEX IF NOT EXISTS ix_fin_plaid_owner ON fin_plaid_items(owner_member, removed_at);
CREATE INDEX IF NOT EXISTS ix_fin_plaid_due ON fin_plaid_items(removed_at, synced_at);
