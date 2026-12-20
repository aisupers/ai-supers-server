CREATE INDEX IF NOT EXISTS idx_board_accounts_email_l ON board_accounts(lower(email));
CREATE INDEX IF NOT EXISTS idx_board_internal_links_email_l ON board_internal_links(lower(email));
