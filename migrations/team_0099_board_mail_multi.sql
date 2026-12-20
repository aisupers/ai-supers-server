CREATE TABLE IF NOT EXISTS ws_mail_accts (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_member INTEGER NOT NULL, email TEXT NOT NULL, pass_enc TEXT NOT NULL, display_name TEXT, delegates TEXT NOT NULL DEFAULT '[]', last_ok_at INTEGER, last_error TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (owner_member, email));
CREATE INDEX IF NOT EXISTS ix_wsmail_accts_owner ON ws_mail_accts(owner_member, id);
INSERT OR IGNORE INTO ws_mail_accts (owner_member, email, pass_enc, display_name, delegates, last_ok_at, last_error, created_at, updated_at) SELECT owner_member, email, pass_enc, display_name, delegates, last_ok_at, last_error, created_at, updated_at FROM ws_mail_account;
ALTER TABLE ws_mail_sent ADD COLUMN acct_id INTEGER;
ALTER TABLE ws_mail_pending ADD COLUMN acct_id INTEGER;
CREATE INDEX IF NOT EXISTS ix_wsmail_sent_acct ON ws_mail_sent(owner_member, acct_id, at);
UPDATE ws_mail_sent SET acct_id = (SELECT id FROM ws_mail_accts a WHERE a.owner_member = ws_mail_sent.owner_member ORDER BY id LIMIT 1) WHERE acct_id IS NULL;
UPDATE ws_mail_pending SET acct_id = (SELECT id FROM ws_mail_accts a WHERE a.owner_member = ws_mail_pending.owner_member ORDER BY id LIMIT 1) WHERE acct_id IS NULL;
DELETE FROM ws_mail_account;
