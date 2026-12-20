export const WS_AI_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_ai_members (member_id INTEGER PRIMARY KEY, vendor TEXT NOT NULL, proto TEXT NOT NULL, base_url TEXT NOT NULL, model TEXT NOT NULL, llm_key_enc TEXT NOT NULL, site_host TEXT NOT NULL, site_key_enc TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);",
    "CREATE TABLE IF NOT EXISTS ws_ai_jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, channel TEXT NOT NULL, requester_id INTEGER, requester_name TEXT, request_msg_id INTEGER, status TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 0, state TEXT, pending TEXT, last_error TEXT, tries INTEGER NOT NULL DEFAULT 0, budget_from INTEGER NOT NULL, next_at INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);",
    "CREATE INDEX IF NOT EXISTS idx_ws_ai_jobs_due ON ws_ai_jobs(status, next_at);",
    "CREATE INDEX IF NOT EXISTS idx_ws_ai_jobs_member ON ws_ai_jobs(member_id, channel, id);",
    "CREATE INDEX IF NOT EXISTS idx_ws_ai_jobs_created ON ws_ai_jobs(created_at);",
    "CREATE TABLE IF NOT EXISTS ws_ai_steps (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, step INTEGER NOT NULL, kind TEXT NOT NULL, name TEXT, ok INTEGER NOT NULL DEFAULT 1, detail TEXT, created_at INTEGER NOT NULL);",
    "CREATE INDEX IF NOT EXISTS idx_ws_ai_steps_job ON ws_ai_steps(job_id, id);",
    "CREATE INDEX IF NOT EXISTS idx_ws_ai_steps_at ON ws_ai_steps(created_at);",
].join("\n");
