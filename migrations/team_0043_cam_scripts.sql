CREATE TABLE IF NOT EXISTS cam_scripts (id INTEGER PRIMARY KEY AUTOINCREMENT, ws INTEGER NOT NULL DEFAULT 0, project TEXT NOT NULL DEFAULT '收件箱', title TEXT NOT NULL, body TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'todo', source TEXT NOT NULL DEFAULT 'boss', video_ids TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, rev INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS idx_cam_scripts_ws_upd ON cam_scripts(ws, updated_at);
CREATE INDEX IF NOT EXISTS idx_cam_scripts_ws_proj ON cam_scripts(ws, project, created_at);
CREATE INDEX IF NOT EXISTS idx_cam_scripts_deleted ON cam_scripts(deleted_at);
