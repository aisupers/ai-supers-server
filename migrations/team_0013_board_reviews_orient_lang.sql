ALTER TABLE board_reviews ADD COLUMN orient TEXT;
ALTER TABLE board_reviews ADD COLUMN lang TEXT;
UPDATE board_reviews SET orient = CASE WHEN file_name LIKE '%竖%' OR title LIKE '%竖%' OR file_name LIKE '%1080x1920%' OR file_name LIKE '%9x16%' THEN 'v' ELSE 'h' END WHERE orient IS NULL;
UPDATE board_reviews SET lang = CASE WHEN file_name LIKE '%英文%' OR title LIKE '%英文%' OR lower(file_name) LIKE '%english%' OR lower(title) LIKE '%english%' THEN 'en' ELSE 'zh' END WHERE lang IS NULL;
