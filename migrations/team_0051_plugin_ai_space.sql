ALTER TABLE ws_plugin_installs ADD COLUMN ai_moved_at INTEGER;
ALTER TABLE ws_plugin_installs ADD COLUMN verified_ver TEXT;
ALTER TABLE ws_plugin_installs ADD COLUMN verified_at INTEGER;
ALTER TABLE ws_plugin_data ADD COLUMN by_member INTEGER;
ALTER TABLE board_members ADD COLUMN resp_by INTEGER;
UPDATE board_members SET resp_by = 0 WHERE kind = 'dev' AND resp_by IS NULL AND id IN (SELECT member FROM ws_plugin_audit WHERE action = 'resp_change');
CREATE TABLE IF NOT EXISTS ws_plugin_errors (id INTEGER PRIMARY KEY AUTOINCREMENT, install_id INTEGER NOT NULL, member INTEGER NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, msg TEXT NOT NULL, src TEXT, line INTEGER, stack TEXT, version TEXT);
CREATE INDEX IF NOT EXISTS idx_ws_plugin_errors_at ON ws_plugin_errors(install_id, at);
CREATE INDEX IF NOT EXISTS idx_ws_plugin_errors_member ON ws_plugin_errors(install_id, member, at);
