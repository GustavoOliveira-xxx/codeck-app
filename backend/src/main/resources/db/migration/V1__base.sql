-- CodeCK: schema base. Compatível com TiDB/MySQL e H2 (modo MySQL).
-- lesson_progress já existia no protótipo (chave learner_id + lesson_id) e é preservada:
-- CREATE TABLE IF NOT EXISTS não altera a tabela existente; colunas novas entram em V2 (migração Java idempotente).
CREATE TABLE IF NOT EXISTS lesson_progress (
  learner_id VARCHAR(64) NOT NULL,
  lesson_id VARCHAR(128) NOT NULL,
  PRIMARY KEY (learner_id, lesson_id)
);

CREATE TABLE users (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash VARCHAR(100) NULL,
  display_name VARCHAR(80) NOT NULL,
  roles VARCHAR(120) NOT NULL DEFAULT 'STUDENT',
  learner_id VARCHAR(64) NOT NULL,
  minor BOOLEAN NOT NULL DEFAULT FALSE,
  guardian_consent_at DATETIME(3) NULL,
  terms_accepted_at DATETIME(3) NULL,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  CONSTRAINT uk_users_email UNIQUE (email),
  CONSTRAINT uk_users_learner UNIQUE (learner_id)
);

CREATE TABLE user_identities (
  provider VARCHAR(16) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  email VARCHAR(254) NULL,
  created_at DATETIME(3) NOT NULL,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX ix_identities_user ON user_identities (user_id);

CREATE TABLE sessions (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL,
  auth_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  user_agent VARCHAR(200) NULL
);
CREATE INDEX ix_sessions_user ON sessions (user_id);

CREATE TABLE auth_tokens (
  token_hash VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  purpose VARCHAR(16) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL
);
CREATE INDEX ix_auth_tokens_user ON auth_tokens (user_id, purpose);

CREATE TABLE learners (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  kind VARCHAR(8) NOT NULL,
  user_id VARCHAR(36) NULL,
  adopted_by VARCHAR(36) NULL,
  adopted_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL
);

CREATE TABLE learner_profiles (
  user_id VARCHAR(36) NOT NULL PRIMARY KEY,
  experience VARCHAR(32) NULL,
  goal VARCHAR(32) NULL,
  interests VARCHAR(400) NULL,
  known_languages VARCHAR(400) NULL,
  difficulties VARCHAR(400) NULL,
  start_choice VARCHAR(16) NULL,
  onboarded_at DATETIME(3) NULL,
  updated_at DATETIME(3) NOT NULL
);

CREATE TABLE preferences (
  user_id VARCHAR(36) NOT NULL PRIMARY KEY,
  ui_locale VARCHAR(8) NOT NULL DEFAULT 'pt-BR',
  timezone VARCHAR(64) NOT NULL DEFAULT 'America/Sao_Paulo',
  reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
  notif_study BOOLEAN NOT NULL DEFAULT TRUE,
  notif_streak BOOLEAN NOT NULL DEFAULT TRUE,
  notif_reviews BOOLEAN NOT NULL DEFAULT TRUE,
  notif_new_content BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_time VARCHAR(5) NOT NULL DEFAULT '19:00',
  quiet_start VARCHAR(5) NOT NULL DEFAULT '22:00',
  quiet_end VARCHAR(5) NOT NULL DEFAULT '08:00',
  email_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  push_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at DATETIME(3) NOT NULL
);

-- Catálogo versionado: cursos, diagnóstico e trilhas usam o mesmo fluxo de publicação.
CREATE TABLE content_items (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  kind VARCHAR(16) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
  published_version INT NULL,
  archived_at DATETIME(3) NULL,
  updated_at DATETIME(3) NOT NULL
);

CREATE TABLE content_versions (
  content_id VARCHAR(64) NOT NULL,
  version INT NOT NULL,
  status VARCHAR(16) NOT NULL,
  document LONGTEXT NOT NULL,
  checksum VARCHAR(64) NOT NULL,
  validation_errors LONGTEXT NULL,
  source VARCHAR(32) NOT NULL,
  created_by VARCHAR(36) NULL,
  created_at DATETIME(3) NOT NULL,
  published_by VARCHAR(36) NULL,
  published_at DATETIME(3) NULL,
  PRIMARY KEY (content_id, version)
);

CREATE TABLE enrollments (
  learner_id VARCHAR(64) NOT NULL,
  course_id VARCHAR(64) NOT NULL,
  enrolled_at DATETIME(3) NOT NULL,
  last_activity_at DATETIME(3) NOT NULL,
  PRIMARY KEY (learner_id, course_id)
);

CREATE TABLE attempts (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  learner_id VARCHAR(64) NOT NULL,
  client_event_id VARCHAR(64) NOT NULL,
  course_id VARCHAR(64) NOT NULL,
  course_version INT NOT NULL,
  lesson_id VARCHAR(128) NULL,
  exercise_id VARCHAR(128) NOT NULL,
  mode VARCHAR(16) NOT NULL,
  session_id VARCHAR(64) NULL,
  correct BOOLEAN NOT NULL,
  status VARCHAR(16) NOT NULL,
  answer_json TEXT NULL,
  hints_used INT NOT NULL DEFAULT 0,
  duration_ms INT NULL,
  offline BOOLEAN NOT NULL DEFAULT FALSE,
  occurred_at DATETIME(3) NOT NULL,
  received_at DATETIME(3) NOT NULL,
  timezone VARCHAR(64) NULL,
  CONSTRAINT uk_attempts_event UNIQUE (learner_id, client_event_id)
);
CREATE INDEX ix_attempts_learner_lesson ON attempts (learner_id, lesson_id);
CREATE INDEX ix_attempts_learner_exercise ON attempts (learner_id, exercise_id);
CREATE INDEX ix_attempts_session ON attempts (learner_id, session_id);
CREATE INDEX ix_attempts_exercise ON attempts (exercise_id);

CREATE TABLE mastery (
  learner_id VARCHAR(64) NOT NULL,
  competency_id VARCHAR(128) NOT NULL,
  course_id VARCHAR(64) NOT NULL,
  correct_count INT NOT NULL DEFAULT 0,
  wrong_count INT NOT NULL DEFAULT 0,
  hint_count INT NOT NULL DEFAULT 0,
  confidence DOUBLE NOT NULL DEFAULT 0,
  last_practiced_at DATETIME(3) NULL,
  PRIMARY KEY (learner_id, competency_id)
);

CREATE TABLE review_items (
  learner_id VARCHAR(64) NOT NULL,
  exercise_id VARCHAR(128) NOT NULL,
  course_id VARCHAR(64) NOT NULL,
  competency_id VARCHAR(128) NULL,
  interval_index INT NOT NULL DEFAULT 0,
  due_at DATETIME(3) NOT NULL,
  last_correct BOOLEAN NOT NULL,
  error_count INT NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (learner_id, exercise_id)
);
CREATE INDEX ix_review_due ON review_items (learner_id, due_at);

CREATE TABLE practice_sessions (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  learner_id VARCHAR(64) NOT NULL,
  mode VARCHAR(16) NOT NULL,
  course_id VARCHAR(64) NULL,
  competency_id VARCHAR(128) NULL,
  minutes INT NULL,
  items_json TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL,
  completed_at DATETIME(3) NULL
);
CREATE INDEX ix_practice_learner ON practice_sessions (learner_id, created_at);

CREATE TABLE sync_events (
  learner_id VARCHAR(64) NOT NULL,
  client_event_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(24) NOT NULL,
  result_json TEXT NOT NULL,
  processed_at DATETIME(3) NOT NULL,
  PRIMARY KEY (learner_id, client_event_id)
);

CREATE TABLE xp_events (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  learner_id VARCHAR(64) NOT NULL,
  event_key VARCHAR(190) NOT NULL,
  amount INT NOT NULL,
  reason VARCHAR(24) NOT NULL,
  ref VARCHAR(190) NULL,
  occurred_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  CONSTRAINT uk_xp_event UNIQUE (learner_id, event_key)
);

CREATE TABLE activity_days (
  learner_id VARCHAR(64) NOT NULL,
  activity_day DATE NOT NULL,
  first_event_at DATETIME(3) NOT NULL,
  PRIMARY KEY (learner_id, activity_day)
);

CREATE TABLE achievements (
  learner_id VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  awarded_at DATETIME(3) NOT NULL,
  PRIMARY KEY (learner_id, code)
);

CREATE TABLE share_links (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  kind VARCHAR(16) NOT NULL,
  ref VARCHAR(64) NOT NULL,
  display_name VARCHAR(80) NULL,
  created_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL
);
CREATE INDEX ix_share_user ON share_links (user_id);

CREATE TABLE certificates (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  code VARCHAR(24) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  course_id VARCHAR(64) NOT NULL,
  course_version INT NOT NULL,
  student_name VARCHAR(80) NOT NULL,
  score DOUBLE NOT NULL,
  public_fields VARCHAR(120) NOT NULL,
  issued_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  CONSTRAINT uk_cert_code UNIQUE (code),
  CONSTRAINT uk_cert_user_course UNIQUE (user_id, course_id)
);

CREATE TABLE diagnostic_states (
  user_id VARCHAR(36) NOT NULL PRIMARY KEY,
  status VARCHAR(16) NOT NULL,
  current_difficulty INT NOT NULL,
  answers_json TEXT NOT NULL,
  result_level VARCHAR(16) NULL,
  started_at DATETIME(3) NOT NULL,
  completed_at DATETIME(3) NULL
);

CREATE TABLE notifications (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  kind VARCHAR(24) NOT NULL,
  dedupe_key VARCHAR(120) NOT NULL,
  params_json TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  read_at DATETIME(3) NULL,
  pushed_at DATETIME(3) NULL,
  CONSTRAINT uk_notification_dedupe UNIQUE (user_id, dedupe_key)
);

CREATE TABLE push_subscriptions (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  endpoint VARCHAR(600) NOT NULL,
  p256dh VARCHAR(200) NOT NULL,
  auth_secret VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL
);
CREATE INDEX ix_push_user ON push_subscriptions (user_id);

CREATE TABLE audit_log (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  actor_id VARCHAR(36) NULL,
  action VARCHAR(48) NOT NULL,
  target VARCHAR(190) NULL,
  details VARCHAR(500) NULL,
  created_at DATETIME(3) NOT NULL
);
