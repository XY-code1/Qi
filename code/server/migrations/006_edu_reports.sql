CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  subject TEXT NOT NULL,
  grade TEXT NOT NULL,
  edition TEXT NOT NULL DEFAULT '人教',
  student_login TEXT NOT NULL,
  kp_title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  weak_points TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  protected INTEGER NOT NULL DEFAULT 0,
  off_topic INTEGER NOT NULL DEFAULT 0,
  payload_json TEXT NOT NULL DEFAULT '{}'
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reports_lesson ON reports (lesson_id);
CREATE INDEX IF NOT EXISTS idx_reports_parent_created ON reports (parent_id, created_at DESC);

CREATE TABLE IF NOT EXISTS consults (
  id TEXT PRIMARY KEY,
  parent_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  live_session_id TEXT,
  status TEXT NOT NULL,
  fail_reason TEXT,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  speak TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_consults_parent_started ON consults (parent_id, started_at DESC);
