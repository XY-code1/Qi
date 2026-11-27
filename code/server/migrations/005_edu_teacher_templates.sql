CREATE TABLE IF NOT EXISTS teacher_templates (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  persona TEXT NOT NULL,
  image_uri TEXT NOT NULL,
  voice TEXT,
  greeting TEXT,
  call_mode TEXT NOT NULL DEFAULT 'video'
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_teacher_templates_kind ON teacher_templates (kind);
