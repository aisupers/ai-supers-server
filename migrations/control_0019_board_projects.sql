CREATE TABLE IF NOT EXISTS board_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  avatar TEXT,
  folder TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
ALTER TABLE board_members ADD COLUMN project_id INTEGER;
ALTER TABLE board_groups ADD COLUMN project_id INTEGER;
CREATE TABLE IF NOT EXISTS board_manager_projects (
  member_id INTEGER NOT NULL,
  project_id INTEGER NOT NULL,
  PRIMARY KEY (member_id, project_id)
);
