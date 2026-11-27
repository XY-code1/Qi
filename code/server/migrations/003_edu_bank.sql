CREATE TABLE IF NOT EXISTS knowledge_points (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  edition TEXT NOT NULL,
  title TEXT NOT NULL,
  script TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  kp_id TEXT NOT NULL,
  stem TEXT NOT NULL,
  choices_json TEXT NOT NULL DEFAULT '[]',
  answer TEXT NOT NULL,
  explain TEXT NOT NULL DEFAULT '',
  qtype TEXT NOT NULL DEFAULT 'choice',
  FOREIGN KEY (kp_id) REFERENCES knowledge_points(id)
);

CREATE INDEX IF NOT EXISTS idx_kp_subject_grade ON knowledge_points (subject, grade);
CREATE INDEX IF NOT EXISTS idx_questions_kp ON questions (kp_id);
