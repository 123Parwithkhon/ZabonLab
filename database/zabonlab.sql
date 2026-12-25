-- ЗабонЛаб: база данных для MySQL 8.0.16+ (открывается в SQLyog)
-- Файл можно запускать повторно: таблицы и данные не удаляются и не дублируются.
-- Слова хранятся с точным сравнением (utf8mb4_bin), чтобы ӣ не считалась буквой и, а ӯ буквой у.

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS zabonlab CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE zabonlab;

-- ========== ОБЩЕЕ ==========

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL COMMENT 'только хеш, не сам пароль',
  full_name VARCHAR(150) NOT NULL,
  role ENUM('student','teacher','expert','admin') NOT NULL DEFAULT 'student',
  university VARCHAR(200) NULL,
  department VARCHAR(200) NULL,
  locale ENUM('tg','ru') NOT NULL DEFAULT 'tg',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB COMMENT='Пользователи';

CREATE TABLE IF NOT EXISTS study_groups (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  teacher_id INT UNSIGNED NOT NULL,
  name VARCHAR(150) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_groups_teacher (teacher_id),
  CONSTRAINT fk_groups_teacher FOREIGN KEY (teacher_id) REFERENCES users (id)
) ENGINE=InnoDB COMMENT='Учебные группы';

CREATE TABLE IF NOT EXISTS group_members (
  group_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, student_id),
  KEY ix_members_student (student_id),
  CONSTRAINT fk_members_group FOREIGN KEY (group_id) REFERENCES study_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_members_student FOREIGN KEY (student_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Студенты в группах';

-- ========== ЛАБОРАТОРИЯ ТЕКСТОВ ==========

CREATE TABLE IF NOT EXISTS texts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  owner_id INT UNSIGNED NOT NULL,
  group_id INT UNSIGNED NULL,
  title VARCHAR(250) NOT NULL,
  author VARCHAR(200) NULL,
  genre VARCHAR(80) NULL,
  year SMALLINT NULL,
  source VARCHAR(500) NULL,
  license VARCHAR(200) NULL COMMENT 'право использования',
  content MEDIUMTEXT NOT NULL,
  visibility ENUM('private','group','public') NOT NULL DEFAULT 'private',
  status ENUM('new','processing','ready','error') NOT NULL DEFAULT 'new',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_texts_owner (owner_id),
  KEY ix_texts_group (group_id),
  KEY ix_texts_visibility (visibility),
  CONSTRAINT fk_texts_owner FOREIGN KEY (owner_id) REFERENCES users (id),
  CONSTRAINT fk_texts_group FOREIGN KEY (group_id) REFERENCES study_groups (id) ON DELETE SET NULL,
  CONSTRAINT ck_texts_public CHECK (visibility <> 'public' OR (source IS NOT NULL AND license IS NOT NULL))
) ENGINE=InnoDB COMMENT='Тексты для анализа';

CREATE TABLE IF NOT EXISTS tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  text_id INT UNSIGNED NOT NULL,
  sentence_index INT UNSIGNED NOT NULL,
  position INT UNSIGNED NOT NULL COMMENT 'номер слова в тексте',
  form VARCHAR(100) COLLATE utf8mb4_bin NOT NULL COMMENT 'слово как в тексте',
  form_lower VARCHAR(100) COLLATE utf8mb4_bin NOT NULL COMMENT 'строчными, для поиска и подсчёта',
  lemma VARCHAR(100) COLLATE utf8mb4_bin NULL,
  pos VARCHAR(30) NULL COMMENT 'часть речи',
  PRIMARY KEY (id),
  UNIQUE KEY uq_tokens_place (text_id, position),
  KEY ix_tokens_form (form_lower, text_id),
  KEY ix_tokens_lemma (lemma, text_id),
  CONSTRAINT fk_tokens_text FOREIGN KEY (text_id) REFERENCES texts (id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Слова текстов';

CREATE TABLE IF NOT EXISTS analyses (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  text_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  type ENUM('frequency','concordance','pos') NOT NULL,
  params JSON NULL,
  result JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_analyses_text (text_id),
  KEY ix_analyses_user (user_id),
  CONSTRAINT fk_analyses_text FOREIGN KEY (text_id) REFERENCES texts (id) ON DELETE CASCADE,
  CONSTRAINT fk_analyses_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Сохранённые результаты анализа';

-- ========== КУРС ==========

CREATE TABLE IF NOT EXISTS lessons (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  author_id INT UNSIGNED NULL,
  title VARCHAR(250) NOT NULL,
  content MEDIUMTEXT NOT NULL,
  order_index INT UNSIGNED NOT NULL,
  language ENUM('tg','ru') NOT NULL DEFAULT 'tg',
  is_published TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_lessons_order (language, order_index),
  KEY ix_lessons_author (author_id),
  CONSTRAINT fk_lessons_author FOREIGN KEY (author_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='Уроки';

CREATE TABLE IF NOT EXISTS assignments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  lesson_id INT UNSIGNED NULL,
  group_id INT UNSIGNED NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  text_id INT UNSIGNED NULL,
  title VARCHAR(250) NOT NULL,
  instructions TEXT NOT NULL,
  due_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_assignments_lesson (lesson_id),
  KEY ix_assignments_group (group_id),
  KEY ix_assignments_author (created_by),
  KEY ix_assignments_text (text_id),
  CONSTRAINT fk_assignments_lesson FOREIGN KEY (lesson_id) REFERENCES lessons (id) ON DELETE SET NULL,
  CONSTRAINT fk_assignments_group FOREIGN KEY (group_id) REFERENCES study_groups (id) ON DELETE CASCADE,
  CONSTRAINT fk_assignments_author FOREIGN KEY (created_by) REFERENCES users (id),
  CONSTRAINT fk_assignments_text FOREIGN KEY (text_id) REFERENCES texts (id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='Задания группам';

CREATE TABLE IF NOT EXISTS submissions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  assignment_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  analysis_id INT UNSIGNED NULL,
  answer TEXT NULL,
  status ENUM('draft','submitted','reviewed') NOT NULL DEFAULT 'draft',
  score TINYINT UNSIGNED NULL,
  teacher_comment TEXT NULL,
  submitted_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_submissions (assignment_id, student_id),
  KEY ix_submissions_student (student_id),
  KEY ix_submissions_analysis (analysis_id),
  CONSTRAINT fk_submissions_assignment FOREIGN KEY (assignment_id) REFERENCES assignments (id) ON DELETE CASCADE,
  CONSTRAINT fk_submissions_student FOREIGN KEY (student_id) REFERENCES users (id),
  CONSTRAINT fk_submissions_analysis FOREIGN KEY (analysis_id) REFERENCES analyses (id) ON DELETE SET NULL,
  CONSTRAINT ck_submissions_score CHECK (score IS NULL OR score <= 100)
) ENGINE=InnoDB COMMENT='Ответы студентов';

-- ========== БАЗА ТЕРМИНОВ ==========

CREATE TABLE IF NOT EXISTS terms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  term_tg VARCHAR(200) COLLATE utf8mb4_bin NOT NULL,
  term_ru VARCHAR(200) NOT NULL,
  term_en VARCHAR(200) NULL,
  definition_tg TEXT NULL,
  field VARCHAR(120) NOT NULL COMMENT 'отрасль',
  source VARCHAR(500) NULL,
  status ENUM('proposed','approved','returned') NOT NULL DEFAULT 'proposed',
  proposed_by INT UNSIGNED NOT NULL,
  reviewed_by INT UNSIGNED NULL,
  review_comment TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_terms_tg (term_tg),
  KEY ix_terms_ru (term_ru),
  KEY ix_terms_en (term_en),
  KEY ix_terms_status (status, field),
  KEY ix_terms_proposed (proposed_by),
  KEY ix_terms_reviewed (reviewed_by),
  CONSTRAINT fk_terms_proposed FOREIGN KEY (proposed_by) REFERENCES users (id),
  CONSTRAINT fk_terms_reviewed FOREIGN KEY (reviewed_by) REFERENCES users (id)
) ENGINE=InnoDB COMMENT='Термины на трёх языках';

-- ========== ПОМОЩНИК ПО ПИСЬМУ ==========

CREATE TABLE IF NOT EXISTS spelling_rules (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(200) NOT NULL,
  explanation_tg TEXT NOT NULL,
  explanation_ru TEXT NULL,
  examples TEXT NULL,
  source VARCHAR(500) NOT NULL COMMENT 'откуда взято правило',
  is_active TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 только после проверки филологом',
  PRIMARY KEY (id)
) ENGINE=InnoDB COMMENT='Правила правописания';

CREATE TABLE IF NOT EXISTS spelling_words (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  wrong_form VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  correct_form VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  rule_id INT UNSIGNED NULL,
  checked_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_spelling_pair (wrong_form, correct_form),
  KEY ix_spelling_rule (rule_id),
  KEY ix_spelling_checked (checked_by),
  CONSTRAINT fk_spelling_rule FOREIGN KEY (rule_id) REFERENCES spelling_rules (id) ON DELETE SET NULL,
  CONSTRAINT fk_spelling_checked FOREIGN KEY (checked_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='Ошибочные и верные написания';

-- ========== ПРОВЕРКА AI ==========

CREATE TABLE IF NOT EXISTS ai_tasks (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category ENUM('grammar','translation','meaning') NOT NULL,
  prompt TEXT NOT NULL,
  reference_answer TEXT NULL,
  author_id INT UNSIGNED NOT NULL,
  is_approved TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY ix_ai_tasks_author (author_id),
  CONSTRAINT fk_ai_tasks_author FOREIGN KEY (author_id) REFERENCES users (id)
) ENGINE=InnoDB COMMENT='Задания для моделей AI';

CREATE TABLE IF NOT EXISTS ai_models (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  version VARCHAR(100) NOT NULL,
  tested_at DATE NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ai_models (name, version, tested_at)
) ENGINE=InnoDB COMMENT='Проверяемые модели';

CREATE TABLE IF NOT EXISTS ai_answers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  task_id INT UNSIGNED NOT NULL,
  model_id INT UNSIGNED NOT NULL,
  answer TEXT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ai_answers (task_id, model_id),
  KEY ix_ai_answers_model (model_id),
  CONSTRAINT fk_ai_answers_task FOREIGN KEY (task_id) REFERENCES ai_tasks (id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_answers_model FOREIGN KEY (model_id) REFERENCES ai_models (id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Ответы моделей';

CREATE TABLE IF NOT EXISTS ai_ratings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  answer_id INT UNSIGNED NOT NULL,
  expert_id INT UNSIGNED NOT NULL,
  score TINYINT UNSIGNED NOT NULL COMMENT '0 неверно, 1 частично, 2 верно',
  comment TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ai_ratings (answer_id, expert_id),
  KEY ix_ai_ratings_expert (expert_id),
  CONSTRAINT fk_ai_ratings_answer FOREIGN KEY (answer_id) REFERENCES ai_answers (id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_ratings_expert FOREIGN KEY (expert_id) REFERENCES users (id),
  CONSTRAINT ck_ai_ratings_score CHECK (score <= 2)
) ENGINE=InnoDB COMMENT='Оценки филологов';

-- ========== АРХИВ ГОВОРОВ ==========

CREATE TABLE IF NOT EXISTS regions (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name_tg VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  name_ru VARCHAR(120) NOT NULL,
  latitude DECIMAL(8,5) NOT NULL,
  longitude DECIMAL(8,5) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_regions_tg (name_tg)
) ENGINE=InnoDB COMMENT='Районы и города для карты';

CREATE TABLE IF NOT EXISTS recordings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  uploaded_by INT UNSIGNED NOT NULL,
  region_id INT UNSIGNED NOT NULL,
  audio_path VARCHAR(300) NOT NULL COMMENT 'путь к файлу, сам звук в базе не хранится',
  transcript TEXT NULL,
  speaker_age_group ENUM('18-30','31-50','51-70','71+') NULL,
  consent_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('draft','review','published','rejected') NOT NULL DEFAULT 'draft',
  reviewed_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_recordings_user (uploaded_by),
  KEY ix_recordings_region (region_id),
  KEY ix_recordings_reviewer (reviewed_by),
  CONSTRAINT fk_recordings_user FOREIGN KEY (uploaded_by) REFERENCES users (id),
  CONSTRAINT fk_recordings_region FOREIGN KEY (region_id) REFERENCES regions (id),
  CONSTRAINT fk_recordings_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id),
  CONSTRAINT ck_recordings_consent CHECK (consent_confirmed = 1 OR status IN ('draft','rejected'))
) ENGINE=InnoDB COMMENT='Записи речи';

CREATE TABLE IF NOT EXISTS dialect_words (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  recording_id INT UNSIGNED NOT NULL,
  word VARCHAR(100) COLLATE utf8mb4_bin NOT NULL,
  literary_form VARCHAR(100) COLLATE utf8mb4_bin NULL,
  meaning VARCHAR(500) NULL,
  PRIMARY KEY (id),
  KEY ix_dialect_recording (recording_id),
  KEY ix_dialect_word (word),
  CONSTRAINT fk_dialect_recording FOREIGN KEY (recording_id) REFERENCES recordings (id) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Слова говоров';

-- ========== НАЧАЛЬНЫЕ ДАННЫЕ ==========

-- Города для карты. Координаты примерные, это точка в центре города.
INSERT IGNORE INTO regions (name_tg, name_ru, latitude, longitude) VALUES
  ('Душанбе', 'Душанбе', 38.56, 68.78),
  ('Хуҷанд', 'Худжанд', 40.28, 69.62),
  ('Бохтар', 'Бохтар', 37.84, 68.78),
  ('Кӯлоб', 'Куляб', 37.91, 69.78),
  ('Хоруғ', 'Хорог', 37.49, 71.55),
  ('Панҷакент', 'Пенджикент', 39.49, 67.61),
  ('Истаравшан', 'Истаравшан', 39.91, 69.00),
  ('Исфара', 'Исфара', 40.12, 70.63);

-- Первый администратор: зарегистрируйтесь на сайте, потом выполните в SQLyog со своей почтой:
-- UPDATE users SET role = 'admin' WHERE email = 'ваша_почта';

-- Проверка: должно быть 19 таблиц и 8 городов.
SELECT
  (SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'zabonlab') AS tables_count,
  (SELECT COUNT(*) FROM regions) AS regions_count;
