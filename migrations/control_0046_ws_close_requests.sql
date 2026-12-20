CREATE TABLE IF NOT EXISTS board_ws_close_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id INTEGER NOT NULL, ws_name TEXT, reason TEXT, requested_by TEXT, email TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_board_ws_close_requests_ws ON board_ws_close_requests(workspace_id, id);
