export const WS_AI_PLAN_SCHEMA = `CREATE TABLE IF NOT EXISTS ws_ai_plan_caps (member_id INTEGER NOT NULL, capability TEXT NOT NULL, ok INTEGER NOT NULL, error TEXT, tested_at INTEGER NOT NULL, PRIMARY KEY (member_id, capability)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS ws_ai_tasks (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, capability TEXT NOT NULL, input_file INTEGER, params TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','taken','done','failed','expired')), result_text TEXT, result_file INTEGER, error TEXT, created_by INTEGER, created_at INTEGER NOT NULL, taken_at INTEGER, done_at INTEGER);
CREATE INDEX IF NOT EXISTS ix_ws_ai_tasks_member ON ws_ai_tasks(member_id, status, id);
ALTER TABLE ws_ai_capmap ADD COLUMN plan_member INTEGER;`;
