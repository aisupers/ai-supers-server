CREATE TABLE IF NOT EXISTS ws_mail_notes (acct_id INTEGER NOT NULL, uid INTEGER NOT NULL, owner_member INTEGER NOT NULL, text TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]', by_member INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (acct_id, uid));
CREATE INDEX IF NOT EXISTS ix_wsmail_notes_owner_at ON ws_mail_notes(owner_member, at);
