CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('parent', 'student')),
  login TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  grade TEXT,
  invite_code TEXT UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS binds (
  parent_id TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (parent_id) REFERENCES users(id),
  FOREIGN KEY (student_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS consents (
  parent_id TEXT PRIMARY KEY,
  accepted_at INTEGER NOT NULL,
  text_version TEXT NOT NULL,
  FOREIGN KEY (parent_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS edu_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_edu_sessions_user ON edu_sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_edu_sessions_expires ON edu_sessions (expires_at);
