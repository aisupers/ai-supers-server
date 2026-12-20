CREATE TABLE IF NOT EXISTS ws_conn_notify (ws INTEGER NOT NULL, member_id INTEGER NOT NULL, conn_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (ws, member_id, conn_id)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS ix_wsconnnotify_conn ON ws_conn_notify(conn_id, ws);
