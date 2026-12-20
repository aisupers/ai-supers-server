CREATE TABLE IF NOT EXISTS ws_confirm_tickets (hash TEXT PRIMARY KEY, confirm_id INTEGER NOT NULL, member_id INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ix_wsconftk_exp ON ws_confirm_tickets(expires_at);
