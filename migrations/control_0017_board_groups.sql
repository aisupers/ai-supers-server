CREATE TABLE IF NOT EXISTS board_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_by INTEGER NOT NULL,
  notice TEXT,
  report_to TEXT,
  avatar TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS board_group_members (
  group_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  added_at INTEGER NOT NULL,
  muted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, member_id)
);
CREATE INDEX IF NOT EXISTS idx_board_group_members_member ON board_group_members(member_id);
ALTER TABLE board_members ADD COLUMN alias TEXT;
ALTER TABLE board_members ADD COLUMN avatar TEXT;
ALTER TABLE board_members ADD COLUMN cover TEXT;
ALTER TABLE board_members ADD COLUMN gender TEXT;
CREATE TABLE IF NOT EXISTS board_reads (
  member_id INTEGER NOT NULL,
  channel TEXT NOT NULL,
  last_read_id INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (member_id, channel)
);
CREATE TABLE IF NOT EXISTS board_favorites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  message_id INTEGER,
  channel TEXT,
  author TEXT,
  content TEXT,
  attachments TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_favorites_member ON board_favorites(member_id, id);
CREATE TABLE IF NOT EXISTS board_moments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  author TEXT NOT NULL,
  content TEXT,
  attachments TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS board_moment_likes (
  moment_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (moment_id, member_id)
);
CREATE TABLE IF NOT EXISTS board_moment_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  moment_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  author TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_moment_comments ON board_moment_comments(moment_id, id);
CREATE TABLE IF NOT EXISTS board_prefs (
  member_id INTEGER PRIMARY KEY,
  prefs TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS board_wakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  requested_by INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  taken_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_board_wakes_member ON board_wakes(member_id, status);
