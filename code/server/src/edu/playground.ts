import crypto from 'node:crypto'
import type { DB } from '../db'
import { hashPasswordSync } from './password'

const PARENT_LOGIN = 'playground_parent'
const STUDENT_LOGIN = 'playground_student'

function bootstrapPassword() {
  return (process.env.OPS_BOOTSTRAP_PASSWORD || 'ops123456').trim() || 'ops123456'
}

export function seedPlaygroundIfEmpty(db: DB) {
  const passwordHash = hashPasswordSync(bootstrapPassword())
  const now = Date.now()
  let parent = db.prepare('SELECT id FROM users WHERE login = ?').get(PARENT_LOGIN) as { id: string } | undefined
  if (!parent) {
    const id = crypto.randomUUID()
    db.prepare(
      'INSERT INTO users (id, role, login, password_hash, grade, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, 'parent', PARENT_LOGIN, passwordHash, null, null, now)
    db.prepare('INSERT INTO consents (parent_id, accepted_at, text_version) VALUES (?, ?, ?)').run(id, now, 'v1-report-record')
    parent = { id }
  }
  let student = db.prepare('SELECT id FROM users WHERE login = ?').get(STUDENT_LOGIN) as { id: string } | undefined
  if (!student) {
    const id = crypto.randomUUID()
    db.prepare(
      'INSERT INTO users (id, role, login, password_hash, grade, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, 'student', STUDENT_LOGIN, passwordHash, '7', crypto.randomBytes(4).toString('hex'), now)
    const bound = db.prepare('SELECT student_id FROM binds WHERE parent_id = ?').get(parent.id)
    if (!bound) {
      db.prepare('INSERT INTO binds (parent_id, student_id, created_at) VALUES (?, ?, ?)').run(parent.id, id, now)
    }
    student = { id }
  }
}

export function playgroundParent(db: DB) {
  seedPlaygroundIfEmpty(db)
  const row = db.prepare('SELECT id, login, grade FROM users WHERE login = ?').get(PARENT_LOGIN) as
    | { id: string; login: string; grade: string | null }
    | undefined
  if (!row) throw new Error('playground parent missing')
  return row
}

export function playgroundStudent(db: DB) {
  seedPlaygroundIfEmpty(db)
  const row = db.prepare('SELECT id, login, grade FROM users WHERE login = ?').get(STUDENT_LOGIN) as
    | { id: string; login: string; grade: string | null }
    | undefined
  if (!row) throw new Error('playground student missing')
  return row
}
