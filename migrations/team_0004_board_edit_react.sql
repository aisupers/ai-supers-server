ALTER TABLE board_messages ADD COLUMN edited_at INTEGER;
ALTER TABLE board_messages ADD COLUMN reactions TEXT;
ALTER TABLE board_messages ADD COLUMN touched_at INTEGER;
ALTER TABLE board_messages ADD COLUMN original_content TEXT;
