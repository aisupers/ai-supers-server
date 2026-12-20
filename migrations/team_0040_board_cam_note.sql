ALTER TABLE board_cam_files ADD COLUMN note TEXT;
ALTER TABLE board_cam_files ADD COLUMN note_at INTEGER;
CREATE INDEX IF NOT EXISTS idx_board_cam_files_note ON board_cam_files(status, note_at);
