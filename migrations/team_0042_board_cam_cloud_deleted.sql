ALTER TABLE board_cam_files ADD COLUMN cloud_deleted_at INTEGER;
ALTER TABLE board_cam_files ADD COLUMN local_confirmed_at INTEGER;
ALTER TABLE board_cam_files ADD COLUMN restore_requested_at INTEGER;
ALTER TABLE board_cam_files ADD COLUMN restore_upload_id TEXT;
ALTER TABLE board_cam_files ADD COLUMN restore_bytes INTEGER;
CREATE INDEX IF NOT EXISTS idx_board_cam_files_restore ON board_cam_files(status, restore_requested_at);
