export const WS_DOC_SCHEMA = [
    "CREATE TABLE IF NOT EXISTS ws_doc_editing (install_id INTEGER NOT NULL, owner_member INTEGER NOT NULL, doc_id TEXT NOT NULL, by_member INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (install_id, owner_member, doc_id)) WITHOUT ROWID",
    "CREATE INDEX IF NOT EXISTS idx_ws_doc_editing_at ON ws_doc_editing(install_id, at)",
    "CREATE TABLE IF NOT EXISTS ws_doc_cards (msg_id INTEGER PRIMARY KEY, install_id INTEGER NOT NULL, owner_member INTEGER NOT NULL, doc_id TEXT NOT NULL, sender INTEGER NOT NULL, sig TEXT NOT NULL, created_at INTEGER NOT NULL)",
    "CREATE INDEX IF NOT EXISTS idx_ws_doc_cards_doc ON ws_doc_cards(install_id, owner_member, doc_id)",
].join(";\n") + ";";
