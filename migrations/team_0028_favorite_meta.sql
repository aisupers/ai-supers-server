ALTER TABLE board_favorites ADD COLUMN title TEXT;
ALTER TABLE board_favorites ADD COLUMN tags TEXT;
CREATE TABLE IF NOT EXISTS board_fav_cats (member_id INTEGER NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (member_id, name)) WITHOUT ROWID;
