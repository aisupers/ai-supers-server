export const BOARD_WS_SCHEMA = `
CREATE TABLE IF NOT EXISTS board_config (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS board_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  fails INTEGER NOT NULL DEFAULT 0,
  device TEXT,
  ua TEXT,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  revoked_at INTEGER,
  revoked_reason TEXT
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
CREATE TABLE IF NOT EXISTS board_group_members (
  group_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  added_at INTEGER NOT NULL,
  muted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, member_id)
);
CREATE TABLE IF NOT EXISTS board_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_by INTEGER NOT NULL,
  notice TEXT,
  report_to TEXT,
  avatar TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
, project_id INTEGER, notice_internal TEXT);
CREATE TABLE IF NOT EXISTS board_manager_projects (
  member_id INTEGER NOT NULL,
  project_id INTEGER NOT NULL,
  PRIMARY KEY (member_id, project_id)
);
CREATE TABLE IF NOT EXISTS board_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER
, alias TEXT, avatar TEXT, cover TEXT, gender TEXT, project_id INTEGER);
CREATE TABLE IF NOT EXISTS board_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  pinned INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
, attachments TEXT, channel TEXT NOT NULL DEFAULT 'main', member_id INTEGER, author TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS board_moment_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  moment_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  author TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS board_moment_likes (
  moment_id INTEGER NOT NULL,
  member_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (moment_id, member_id)
);
CREATE TABLE IF NOT EXISTS board_moments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  author TEXT NOT NULL,
  content TEXT,
  attachments TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS board_prefs (
  member_id INTEGER PRIMARY KEY,
  prefs TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS board_presence (
  member_id INTEGER PRIMARY KEY,
  data TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS board_projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  avatar TEXT,
  folder TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
, info TEXT);
CREATE TABLE IF NOT EXISTS board_reads (
  member_id INTEGER NOT NULL,
  channel TEXT NOT NULL,
  last_read_id INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (member_id, channel)
);
CREATE TABLE IF NOT EXISTS board_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  device TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS board_todos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  note TEXT,
  sort INTEGER,
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  done_at INTEGER
, channel TEXT, estimate TEXT, done_by INTEGER, reminded_at INTEGER);
CREATE TABLE IF NOT EXISTS board_wakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL,
  requested_by INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  taken_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_board_todos_channel ON board_todos(channel, status);
`;
