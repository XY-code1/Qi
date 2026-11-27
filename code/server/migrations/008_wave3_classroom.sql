CREATE TABLE IF NOT EXISTS board_scripts (
  id TEXT PRIMARY KEY,
  kp_id TEXT NOT NULL,
  step_count INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_board_scripts_kp ON board_scripts (kp_id);

CREATE TABLE IF NOT EXISTS board_script_steps (
  script_id TEXT NOT NULL,
  id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (script_id, id)
);
CREATE INDEX IF NOT EXISTS idx_board_steps_seq ON board_script_steps (script_id, seq);

CREATE TABLE IF NOT EXISTS lesson_board_state (
  lesson_id TEXT PRIMARY KEY,
  script_id TEXT,
  current_step_id TEXT,
  revealed_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS utterance_events (
  id TEXT PRIMARY KEY,
  lesson_id TEXT NOT NULL,
  at TEXT NOT NULL,
  label TEXT NOT NULL,
  reply_mode TEXT NOT NULL,
  path_item_id TEXT NOT NULL,
  changed_mastery INTEGER NOT NULL DEFAULT 0,
  changed_path INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_utt_lesson ON utterance_events (lesson_id, at);

CREATE TABLE IF NOT EXISTS classroom_sessions (
  lesson_id TEXT PRIMARY KEY,
  renderer TEXT NOT NULL,
  ready_at TEXT,
  fail_code TEXT,
  pose TEXT
);
