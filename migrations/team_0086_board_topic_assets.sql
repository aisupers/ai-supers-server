ALTER TABLE board_topics ADD COLUMN asset_folder TEXT;
CREATE TABLE IF NOT EXISTS board_topic_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'video',
  subfolder TEXT NOT NULL DEFAULT '原视频',
  source_url TEXT,
  gf_channel TEXT,
  gf_id TEXT,
  filename TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_topic_assets_topic ON board_topic_assets(topic_id);
CREATE INDEX IF NOT EXISTS idx_board_topic_assets_status ON board_topic_assets(status, created_at);
