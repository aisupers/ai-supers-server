CREATE INDEX IF NOT EXISTS idx_board_messages_channel_id ON board_messages(channel, id);
CREATE INDEX IF NOT EXISTS idx_board_group_members_member ON board_group_members(member_id);
CREATE INDEX IF NOT EXISTS idx_board_wakes_member ON board_wakes(member_id, status);
