CREATE TABLE IF NOT EXISTS board_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  source TEXT,
  why_us TEXT,
  core TEXT,
  series TEXT,
  line TEXT NOT NULL DEFAULT 'ip',
  stage TEXT NOT NULL DEFAULT 'idea',
  owner_member_id INTEGER,
  owner_name TEXT,
  plan_at INTEGER,
  priority INTEGER NOT NULL DEFAULT 0,
  retro_goal TEXT,
  retro_actual TEXT,
  retro_link TEXT,
  retro_next TEXT,
  files TEXT,
  refs TEXT,
  created_by INTEGER,
  created_name TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS idx_board_topics_st ON board_topics(status, stage, updated_at);
CREATE INDEX IF NOT EXISTS idx_board_topics_owner ON board_topics(owner_member_id, status);
CREATE TABLE IF NOT EXISTS board_post_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL,
  prepub_id INTEGER,
  platform TEXT NOT NULL,
  win TEXT NOT NULL DEFAULT 'other',
  views INTEGER,
  likes INTEGER,
  comments INTEGER,
  shares INTEGER,
  saves INTEGER,
  follows INTEGER,
  dms INTEGER,
  deals INTEGER,
  shot TEXT,
  note TEXT,
  filled_by INTEGER,
  filled_name TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_post_metrics_topic ON board_post_metrics(topic_id, created_at);
CREATE INDEX IF NOT EXISTS idx_board_post_metrics_prepub ON board_post_metrics(prepub_id);
CREATE TABLE IF NOT EXISTS board_agent_jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, member_name TEXT, kind TEXT NOT NULL DEFAULT 'gen', parent_id INTEGER, input TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued', output TEXT, error TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, saved INTEGER NOT NULL DEFAULT 0, saved_at INTEGER, filed INTEGER NOT NULL DEFAULT 0);
ALTER TABLE board_reviews ADD COLUMN topic_id INTEGER;
ALTER TABLE board_prepubs ADD COLUMN topic_id INTEGER;
ALTER TABLE board_agent_jobs ADD COLUMN topic_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_board_reviews_topic ON board_reviews(topic_id) WHERE topic_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_board_prepubs_topic ON board_prepubs(topic_id) WHERE topic_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_board_agent_jobs_topic ON board_agent_jobs(topic_id) WHERE topic_id IS NOT NULL;
