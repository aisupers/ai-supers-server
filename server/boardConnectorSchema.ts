export const WS_CONN_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_connectors (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, endpoint TEXT, cred_sealed TEXT NOT NULL, scopes_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'active', created_by INTEGER NOT NULL, created_at INTEGER NOT NULL, revoked_at INTEGER, tools_cache TEXT, tools_at INTEGER, tools_approved_json TEXT NOT NULL DEFAULT '{}', summary_json TEXT, summary_at INTEGER, remote_ref TEXT)",
    "CREATE INDEX IF NOT EXISTS ix_wsconn_status ON ws_connectors(status)",
    "CREATE TABLE IF NOT EXISTS ws_connector_calls (id INTEGER PRIMARY KEY, connector_id INTEGER NOT NULL, member_id INTEGER, tool TEXT NOT NULL, ok INTEGER NOT NULL, ms INTEGER, err TEXT, created_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wsconncalls_conn_at ON ws_connector_calls(connector_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_wsconncalls_at ON ws_connector_calls(created_at)",
    "CREATE TABLE IF NOT EXISTS ws_confirms (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, member_id INTEGER, requester TEXT, channel TEXT, summary TEXT NOT NULL, payload_sealed TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', result TEXT, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, decided_by INTEGER, decided_at INTEGER)",
    "CREATE INDEX IF NOT EXISTS ix_wsconfirms_status ON ws_confirms(status, expires_at)",
].join(";\n") + ";";
export const WS_CONFIRM_TICKET_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_confirm_tickets (hash TEXT PRIMARY KEY, confirm_id INTEGER NOT NULL, member_id INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER, created_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS ix_wsconftk_exp ON ws_confirm_tickets(expires_at)",
].join(";\n") + ";";
export const WS_CONN_NOTIFY_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_conn_notify (ws INTEGER NOT NULL, member_id INTEGER NOT NULL, conn_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (ws, member_id, conn_id)) WITHOUT ROWID",
    "CREATE INDEX IF NOT EXISTS ix_wsconnnotify_conn ON ws_conn_notify(conn_id, ws)",
].join(";\n") + ";";
export const WS_CONN_FEISHU_SCHEMA = [
    "ALTER TABLE ws_connectors ADD COLUMN token_sealed TEXT",
    "ALTER TABLE ws_connectors ADD COLUMN token_exp INTEGER",
].join(";\n") + ";";
