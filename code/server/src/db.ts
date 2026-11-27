import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { loadConfig } from './config'
import { seedOpsIfEmpty } from './edu/authz'
import { seedPlaygroundIfEmpty } from './edu/playground'
import { seedRenjiaoIfEmpty } from './edu/bank'
import { ensureGrade7Pack } from './edu/content-pack'

const here = path.dirname(fileURLToPath(import.meta.url))

export type DB = Database.Database

let db: DB | null = null

export function getDb(): DB {
  if (db) return db
  const config = loadConfig()
  fs.mkdirSync(config.uploadsDir, { recursive: true })
  db = new Database(config.dbFile)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 3000')
  migrate(db)
  applySqlJournal(db)
  ensureUsersOpsRole(db)
  seedOpsIfEmpty(db)
  seedPlaygroundIfEmpty(db)
  seedRenjiaoIfEmpty(db)
  ensureGrade7Pack(db)
  return db
}

/**
 * 单租户版默认 user_id = 'local'。
 * 保留 user_id 列是为了未来多用户扩展时迁移成本最低。
 */
export const DEFAULT_USER = 'local'

function migrate(db: DB) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS live_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'local',
      live_id TEXT,
      call_mode TEXT NOT NULL DEFAULT 'audio',
      persona TEXT NOT NULL,
      avatar_uri TEXT NOT NULL,
      voice TEXT,
      knowledge_title TEXT,
      knowledge_uri TEXT,
      knowledge_text TEXT,
      status TEXT NOT NULL DEFAULT 'created',
      rtc_json TEXT NOT NULL DEFAULT '{}',
      live_json TEXT NOT NULL DEFAULT '{}',
      billed_seconds INTEGER NOT NULL DEFAULT 0,
      credits_cost REAL,
      contact_id TEXT,
      client_last_seen_at INTEGER,
      client_network_type TEXT,
      trace_id TEXT,
      hangup_reason TEXT,
      error_message TEXT,
      created_at INTEGER NOT NULL,
      started_at INTEGER,
      ended_at INTEGER,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_live_sessions_user_created ON live_sessions (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_live_sessions_live_id ON live_sessions (live_id);

    CREATE TABLE IF NOT EXISTS live_events (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT 'local',
      direction TEXT NOT NULL,
      event_type TEXT,
      payload TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_live_events_session_created ON live_events (session_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS signal_tickets (
      ticket_hash TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT 'local',
      live_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_signal_tickets_expires ON signal_tickets (expires_at);

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'local',
      name TEXT NOT NULL,
      relation TEXT,
      user_nickname TEXT,
      persona TEXT,
      memory TEXT,
      speech_style TEXT,
      avatar_uri TEXT,
      voice TEXT,
      knowledge_title TEXT,
      knowledge_uri TEXT,
      knowledge_text TEXT,
      last_message TEXT,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_contacts_user_updated ON contacts (user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      contact_id TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT 'local',
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      model TEXT,
      session_id TEXT,
      source_event_id TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_contact_messages_source_event
      ON contact_messages (contact_id, source_event_id)
      WHERE source_event_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_contact_messages_contact_created ON contact_messages (contact_id, created_at ASC);

    CREATE TABLE IF NOT EXISTS custom_voices (
      voice_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'local',
      display_name TEXT NOT NULL,
      source_audio_url TEXT,
      demo_audio_url TEXT,
      preview_text TEXT,
      usage_scope TEXT NOT NULL DEFAULT 'live',
      state TEXT NOT NULL DEFAULT 'processing',
      clone_error TEXT,
      last_used_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_custom_voices_user_updated ON custom_voices (user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS live_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      user_id TEXT NOT NULL DEFAULT 'local',
      subject_type TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata TEXT NOT NULL DEFAULT '{}',
      source_event_id TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (session_id) REFERENCES live_sessions(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_live_messages_source
      ON live_messages (session_id, source_event_id)
      WHERE source_event_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_live_messages_session_created
      ON live_messages (session_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_live_messages_subject
      ON live_messages (user_id, subject_type, subject_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'local',
      subject_type TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      session_id TEXT,
      content TEXT NOT NULL,
      type TEXT NOT NULL,
      token_count INTEGER NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'ready',
      last_error TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_memories_subject_type
      ON memories (user_id, subject_type, subject_id, type, updated_at DESC);

    CREATE TABLE IF NOT EXISTS memory_settings (
      user_id TEXT PRIMARY KEY,
      enabled INTEGER NOT NULL DEFAULT 1,
      auto_inject INTEGER NOT NULL DEFAULT 1,
      summary_threshold INTEGER NOT NULL DEFAULT 20,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS memory_jobs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL DEFAULT 'local',
      session_id TEXT NOT NULL,
      subject_type TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      duration_ms INTEGER,
      prompt_tokens INTEGER,
      completion_tokens INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_memory_jobs_session
      ON memory_jobs (session_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_memory_jobs_status
      ON memory_jobs (status, updated_at ASC);
  `)
  ensureColumn(db, 'live_sessions', 'title', 'TEXT')
  ensureColumn(db, 'live_sessions', 'memory_subject_type', 'TEXT')
  ensureColumn(db, 'live_sessions', 'memory_subject_id', 'TEXT')
  ensureColumn(db, 'live_sessions', 'memory_injected_chars', 'INTEGER NOT NULL DEFAULT 0')
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_live_sessions_memory_subject
      ON live_sessions (user_id, memory_subject_type, memory_subject_id, created_at DESC);
  `)
}

/** SQLite 无法 ALTER CHECK；journal 事务内也不能关 FK。在事务外重建 users。 */
function ensureUsersOpsRole(db: DB) {
  const row = db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='users'`).get() as
    | { sql: string }
    | undefined
  if (row?.sql?.includes("'ops'")) return
  db.pragma('foreign_keys = OFF')
  try {
    db.exec(`
      CREATE TABLE users_v2 (
        id TEXT PRIMARY KEY,
        role TEXT NOT NULL CHECK (role IN ('parent', 'student', 'ops')),
        login TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        grade TEXT,
        invite_code TEXT UNIQUE,
        created_at INTEGER NOT NULL
      );
      INSERT INTO users_v2 (id, role, login, password_hash, grade, invite_code, created_at)
        SELECT id, role, login, password_hash, grade, invite_code, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_v2 RENAME TO users;
    `)
  } finally {
    db.pragma('foreign_keys = ON')
  }
}

function ensureColumn(db: DB, table: string, column: string, ddl: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  if (cols.some(col => col.name === column)) return
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`)
}

/** 递增 SQL；失败抛错，不空库启动 */
function applySqlJournal(db: DB) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `)
  const dir = path.resolve(here, '../migrations')
  if (!fs.existsSync(dir)) return
  const files = fs.readdirSync(dir).filter(name => name.endsWith('.sql')).sort()
  const applied = new Set(
    (db.prepare('SELECT id FROM schema_migrations').all() as { id: string }[]).map(row => row.id),
  )
  for (const file of files) {
    if (applied.has(file)) continue
    const sql = fs.readFileSync(path.join(dir, file), 'utf8')
    const run = db.transaction(() => {
      db.exec(sql)
      db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)').run(file, Date.now())
    })
    run()
  }
}
