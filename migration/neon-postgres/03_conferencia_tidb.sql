-- CodeCK: as mesmas conferências de 03_conferencia_postgres.sql, na origem (TiDB/MySQL), somente leitura.
-- Troque o e-mail abaixo (não faça commit do arquivo com um e-mail real) e rode com a conta de leitura:
--   mysql --ssl-mode=VERIFY_IDENTITY --ssl-ca=infrastructure/certificates/isrgrootx1.pem \
--         -h "$TIDB_HOST" -P 4000 -u "$TIDB_USER" -p "$TIDB_DATABASE" < 03_conferencia_tidb.sql
-- Os resultados de cada bloco precisam ser idênticos aos do Neon.
SET @email = 'troque-pelo-seu-email@exemplo.com';
SET time_zone = '+00:00';

SELECT '1. Linhas por tabela' AS bloco;
SELECT 'users' AS tabela, COUNT(*) AS linhas FROM users
UNION ALL SELECT 'user_identities', COUNT(*) FROM user_identities
UNION ALL SELECT 'sessions', COUNT(*) FROM sessions
UNION ALL SELECT 'auth_tokens', COUNT(*) FROM auth_tokens
UNION ALL SELECT 'learners', COUNT(*) FROM learners
UNION ALL SELECT 'learner_profiles', COUNT(*) FROM learner_profiles
UNION ALL SELECT 'preferences', COUNT(*) FROM preferences
UNION ALL SELECT 'content_items', COUNT(*) FROM content_items
UNION ALL SELECT 'content_versions', COUNT(*) FROM content_versions
UNION ALL SELECT 'enrollments', COUNT(*) FROM enrollments
UNION ALL SELECT 'lesson_progress', COUNT(*) FROM lesson_progress
UNION ALL SELECT 'attempts', COUNT(*) FROM attempts
UNION ALL SELECT 'mastery', COUNT(*) FROM mastery
UNION ALL SELECT 'review_items', COUNT(*) FROM review_items
UNION ALL SELECT 'practice_sessions', COUNT(*) FROM practice_sessions
UNION ALL SELECT 'sync_events', COUNT(*) FROM sync_events
UNION ALL SELECT 'xp_events', COUNT(*) FROM xp_events
UNION ALL SELECT 'activity_days', COUNT(*) FROM activity_days
UNION ALL SELECT 'achievements', COUNT(*) FROM achievements
UNION ALL SELECT 'share_links', COUNT(*) FROM share_links
UNION ALL SELECT 'certificates', COUNT(*) FROM certificates
UNION ALL SELECT 'diagnostic_states', COUNT(*) FROM diagnostic_states
UNION ALL SELECT 'notifications', COUNT(*) FROM notifications
UNION ALL SELECT 'push_subscriptions', COUNT(*) FROM push_subscriptions
UNION ALL SELECT 'audit_log', COUNT(*) FROM audit_log
UNION ALL SELECT 'demo_products', COUNT(*) FROM demo_products
UNION ALL SELECT 'demo_coupons', COUNT(*) FROM demo_coupons
UNION ALL SELECT 'demo_orders', COUNT(*) FROM demo_orders
UNION ALL SELECT 'demo_order_items', COUNT(*) FROM demo_order_items
UNION ALL SELECT 'demo_payments', COUNT(*) FROM demo_payments
UNION ALL SELECT 'demo_refunds', COUNT(*) FROM demo_refunds
UNION ALL SELECT 'demo_webhook_events', COUNT(*) FROM demo_webhook_events
UNION ALL SELECT 'demo_enrollments', COUNT(*) FROM demo_enrollments
ORDER BY 1;

SELECT '2. Vínculos' AS bloco;
SELECT 'users sem learner' AS vinculo, COUNT(*) AS orfaos FROM users u WHERE NOT EXISTS (SELECT 1 FROM learners l WHERE l.id = u.learner_id)
UNION ALL SELECT 'learners sem conta', COUNT(*) FROM learners l WHERE l.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = l.user_id)
UNION ALL SELECT 'lesson_progress sem learner', COUNT(*) FROM lesson_progress p WHERE NOT EXISTS (SELECT 1 FROM learners l WHERE l.id = p.learner_id)
UNION ALL SELECT 'attempts sem learner', COUNT(*) FROM attempts a WHERE NOT EXISTS (SELECT 1 FROM learners l WHERE l.id = a.learner_id)
UNION ALL SELECT 'xp_events sem learner', COUNT(*) FROM xp_events x WHERE NOT EXISTS (SELECT 1 FROM learners l WHERE l.id = x.learner_id)
UNION ALL SELECT 'activity_days sem learner', COUNT(*) FROM activity_days d WHERE NOT EXISTS (SELECT 1 FROM learners l WHERE l.id = d.learner_id)
UNION ALL SELECT 'achievements sem learner', COUNT(*) FROM achievements a WHERE NOT EXISTS (SELECT 1 FROM learners l WHERE l.id = a.learner_id)
UNION ALL SELECT 'sessions sem conta', COUNT(*) FROM sessions s WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s.user_id)
UNION ALL SELECT 'preferences sem conta', COUNT(*) FROM preferences p WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = p.user_id)
UNION ALL SELECT 'diagnostic_states sem conta', COUNT(*) FROM diagnostic_states d WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = d.user_id)
UNION ALL SELECT 'curso publicado sem versão', COUNT(*) FROM content_items i WHERE i.published_version IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM content_versions v WHERE v.content_id = i.id AND v.version = i.published_version)
ORDER BY 1;

SELECT '3. Duplicatas' AS bloco;
SELECT 'attempts' AS tabela, learner_id, client_event_id AS chave, COUNT(*) FROM attempts GROUP BY learner_id, client_event_id HAVING COUNT(*) > 1
UNION ALL SELECT 'xp_events', learner_id, event_key, COUNT(*) FROM xp_events GROUP BY learner_id, event_key HAVING COUNT(*) > 1
UNION ALL SELECT 'users (e-mail sem diferenciar maiúsculas)', MIN(id), LOWER(email), COUNT(*) FROM users GROUP BY LOWER(email) HAVING COUNT(*) > 1;

SELECT '4. Cursos publicados' AS bloco;
SELECT i.id, i.published_version, v.status, v.checksum, DATE_FORMAT(v.published_at, '%Y-%m-%d %H:%i:%s.%f') AS publicado_utc
FROM content_items i LEFT JOIN content_versions v ON v.content_id = i.id AND v.version = i.published_version
ORDER BY i.id;

SELECT '5. Progresso por conta' AS bloco;
SELECT u.id,
       (SELECT COUNT(*) FROM lesson_progress p WHERE p.learner_id = u.learner_id AND p.completed) AS aulas_concluidas,
       (SELECT COUNT(*) FROM lesson_progress p WHERE p.learner_id = u.learner_id AND NOT p.completed) AS aulas_em_andamento,
       (SELECT COUNT(*) FROM attempts a WHERE a.learner_id = u.learner_id) AS tentativas,
       (SELECT COUNT(*) FROM attempts a WHERE a.learner_id = u.learner_id AND a.correct) AS tentativas_corretas,
       (SELECT COALESCE(SUM(x.amount), 0) FROM xp_events x WHERE x.learner_id = u.learner_id) AS xp,
       (SELECT COUNT(*) FROM activity_days d WHERE d.learner_id = u.learner_id) AS dias_ativos,
       (SELECT DATE_FORMAT(MAX(d.activity_day), '%Y-%m-%d') FROM activity_days d WHERE d.learner_id = u.learner_id) AS ultimo_dia,
       (SELECT COUNT(*) FROM achievements c WHERE c.learner_id = u.learner_id) AS conquistas,
       (SELECT s.status FROM diagnostic_states s WHERE s.user_id = u.id) AS diagnostico,
       (SELECT CONCAT(f.ui_locale, ' ', f.timezone, ' ', f.reminder_time) FROM preferences f WHERE f.user_id = u.id) AS preferencias,
       MD5(COALESCE(u.password_hash, '')) AS resumo_hash_senha
FROM users u
ORDER BY u.id;

SELECT '6. Ofensiva' AS bloco;
WITH d AS (
  SELECT learner_id, activity_day,
         DATE_SUB(activity_day, INTERVAL ROW_NUMBER() OVER (PARTITION BY learner_id ORDER BY activity_day) DAY) AS grupo
  FROM activity_days
), g AS (
  SELECT learner_id, grupo, COUNT(*) AS dias, MAX(activity_day) AS fim FROM d GROUP BY learner_id, grupo
)
SELECT u.id, g.dias AS ofensiva_final, DATE_FORMAT(g.fim, '%Y-%m-%d') AS ultimo_dia
FROM users u JOIN g ON g.learner_id = u.learner_id
WHERE g.fim = (SELECT MAX(activity_day) FROM activity_days x WHERE x.learner_id = u.learner_id)
ORDER BY u.id;

SELECT '7. Aulas da conta informada' AS bloco;
SELECT p.lesson_id, p.course_id, p.status, p.completed, p.completed_via, p.score, p.attempt_count,
       DATE_FORMAT(p.completed_at, '%Y-%m-%d %H:%i:%s.%f') AS concluida_utc,
       (SELECT COUNT(*) FROM attempts a WHERE a.learner_id = p.learner_id AND a.lesson_id = p.lesson_id) AS tentativas_registradas
FROM users u JOIN lesson_progress p ON p.learner_id = u.learner_id
WHERE u.email = LOWER(TRIM(@email))
ORDER BY p.completed DESC, p.lesson_id;

SELECT '8. Candidatas a aulas recuperadas' AS bloco;
SELECT p.learner_id, p.lesson_id, p.completed_via, DATE_FORMAT(p.completed_at, '%Y-%m-%d %H:%i:%s.%f') AS concluida_utc
FROM lesson_progress p
WHERE p.completed AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.learner_id = p.learner_id AND a.lesson_id = p.lesson_id)
ORDER BY p.learner_id, p.lesson_id;
