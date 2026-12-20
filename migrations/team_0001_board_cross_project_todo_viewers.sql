INSERT INTO board_config (k, v) VALUES ('cross_project_todo_viewers', '2,10,51,72')
  ON CONFLICT(k) DO UPDATE SET v = excluded.v;
