UPDATE ws_moderation SET content = NULL, context_json = NULL, author = NULL
 WHERE content IS NOT NULL OR context_json IS NOT NULL OR author IS NOT NULL;
UPDATE board_messages
   SET content = substr(content, 1, instr(content, ' · 片段「') - 1) || substr(content, instr(content, '」' || char(10)) + 1)
 WHERE channel = 'c:42' AND author = '系统' AND instr(content, '工作台审查') > 0 AND instr(content, ' · 片段「') > 0 AND instr(content, '」' || char(10)) > 0;
