ALTER TABLE knowledge_points ADD COLUMN chapter_id TEXT;
ALTER TABLE knowledge_points ADD COLUMN curriculum_tag TEXT;
ALTER TABLE questions ADD COLUMN difficulty TEXT NOT NULL DEFAULT 'basic';
ALTER TABLE lessons ADD COLUMN path_item_id TEXT;
ALTER TABLE lessons ADD COLUMN kp_id TEXT;

CREATE TABLE IF NOT EXISTS knowledge_chapters (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  seq INTEGER NOT NULL,
  title TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chapters_subj_grade ON knowledge_chapters (subject, grade, seq);

CREATE TABLE IF NOT EXISTS knowledge_prereqs (
  kp_id TEXT NOT NULL,
  requires_kp_id TEXT NOT NULL,
  PRIMARY KEY (kp_id, requires_kp_id)
);

CREATE TABLE IF NOT EXISTS mastery (
  student_id TEXT NOT NULL,
  kp_id TEXT NOT NULL,
  state TEXT NOT NULL,
  consecutive_correct INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (student_id, kp_id)
);
CREATE INDEX IF NOT EXISTS idx_mastery_student ON mastery (student_id, state);

CREATE TABLE IF NOT EXISTS mastery_events (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  kp_id TEXT NOT NULL,
  question_id TEXT,
  correct INTEGER,
  from_state TEXT,
  to_state TEXT,
  at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS diagnostic_attempts (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  submitted_at INTEGER,
  item_count INTEGER NOT NULL,
  correct_count INTEGER,
  chapter_gaps_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_diag_student ON diagnostic_attempts (student_id, subject, grade, status);

CREATE TABLE IF NOT EXISTS diagnostic_items (
  attempt_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  kp_id TEXT NOT NULL,
  chapter_id TEXT,
  student_answer TEXT,
  correct INTEGER,
  PRIMARY KEY (attempt_id, seq)
);

CREATE TABLE IF NOT EXISTS learning_paths (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  engine_version TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_paths_student_subj ON learning_paths (student_id, subject, grade);

CREATE TABLE IF NOT EXISTS path_items (
  id TEXT PRIMARY KEY,
  path_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  kp_id TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'engine',
  FOREIGN KEY (path_id) REFERENCES learning_paths(id)
);
CREATE INDEX IF NOT EXISTS idx_path_items_due ON path_items (path_id, due_date, status);

CREATE TABLE IF NOT EXISTS wrong_items (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  kp_id TEXT NOT NULL,
  source TEXT NOT NULL,
  wrong_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_wrong_student ON wrong_items (student_id, resolved_at);
