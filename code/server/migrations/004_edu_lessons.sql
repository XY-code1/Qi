CREATE TABLE IF NOT EXISTS lessons (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'student_lesson',
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  phase TEXT NOT NULL,
  status TEXT NOT NULL,
  completion TEXT,
  live_session_id TEXT,
  fail_reason TEXT,
  current_question_id TEXT,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  state_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (student_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_lessons_student_status ON lessons (student_id, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lessons_student_active
  ON lessons(student_id) WHERE status = 'in_progress';

CREATE TABLE IF NOT EXISTS lesson_events (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  type TEXT NOT NULL,
  ok INTEGER NOT NULL DEFAULT 1,
  error_code TEXT,
  digest TEXT,
  FOREIGN KEY (lesson_id) REFERENCES lessons(id)
);
CREATE INDEX IF NOT EXISTS idx_lesson_events_lesson_at ON lesson_events (lesson_id, at);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  correct INTEGER NOT NULL,
  at INTEGER NOT NULL,
  hints_used INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (lesson_id) REFERENCES lessons(id)
);
CREATE INDEX IF NOT EXISTS idx_attempts_lesson ON attempts (lesson_id, at);
