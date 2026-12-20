CREATE TABLE IF NOT EXISTS doc_folders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  created_by INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_doc_folders_parent ON doc_folders(parent_id);
CREATE TABLE IF NOT EXISTS docs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  format TEXT NOT NULL,
  current_version INTEGER NOT NULL DEFAULT 1,
  size INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  updated_by INTEGER,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER,
  deleted_by INTEGER
);
CREATE INDEX IF NOT EXISTS idx_docs_folder ON docs(folder_id, deleted_at, updated_at);
CREATE INDEX IF NOT EXISTS idx_docs_deleted ON docs(deleted_at);
CREATE TABLE IF NOT EXISTS doc_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id INTEGER NOT NULL,
  no INTEGER NOT NULL,
  blob_sha TEXT NOT NULL,
  size INTEGER NOT NULL,
  mime TEXT,
  note TEXT,
  created_by INTEGER,
  created_at INTEGER NOT NULL,
  restored_from INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_doc_versions_doc_no ON doc_versions(doc_id, no);
