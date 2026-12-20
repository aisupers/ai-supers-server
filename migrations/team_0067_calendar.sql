CREATE TABLE IF NOT EXISTS ws_calendar_events (id TEXT PRIMARY KEY, owner_member INTEGER NOT NULL, project_id INTEGER, channel TEXT, visibility TEXT NOT NULL DEFAULT 'private', title TEXT NOT NULL, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, all_day INTEGER NOT NULL DEFAULT 0, tz TEXT, source TEXT NOT NULL DEFAULT 'manual', source_ref TEXT, note TEXT, created_by INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
CREATE INDEX IF NOT EXISTS ix_wscal_owner_start ON ws_calendar_events(owner_member, deleted_at, start_at);
CREATE INDEX IF NOT EXISTS ix_wscal_channel_start ON ws_calendar_events(channel, deleted_at, start_at);
CREATE INDEX IF NOT EXISTS ix_wscal_project_start ON ws_calendar_events(project_id, start_at);
CREATE INDEX IF NOT EXISTS ix_wscal_owner_created ON ws_calendar_events(owner_member, created_at);
CREATE TABLE IF NOT EXISTS ws_calendar_prefs (owner_member INTEGER PRIMARY KEY, tz TEXT, updated_at INTEGER NOT NULL);
ALTER TABLE board_todos ADD COLUMN due_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_board_todos_due ON board_todos(member_id, due_at);
CREATE INDEX IF NOT EXISTS idx_board_reminders_owner ON board_reminders(created_by, active, next_at);
