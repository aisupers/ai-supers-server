CREATE INDEX IF NOT EXISTS idx_board_reviews_file ON board_reviews(file_id, channel);
CREATE INDEX IF NOT EXISTS idx_board_reviews_cover ON board_reviews(cover_file_id, channel);
CREATE INDEX IF NOT EXISTS idx_board_prepubs_channel ON board_prepubs(channel, id);
