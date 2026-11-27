import crypto from 'node:crypto'
import type { DB } from '../db'
import { EduError } from './errors'
import { hashPassword, hashPasswordSync, verifyPassword } from './password'
import { createSession, type EduRole } from './session'

const CONSENT_VERSION = 'v1-report-record'

type UserRow = {
  id: string
  role: EduRole
  login: string
  password_hash: string
  grade: string | null
  invite_code: string | null
}

const ROLES: EduRole[] = ['parent', 'student', 'ops']

export function seedOpsIfEmpty(db: DB) {
  const existing = db.prepare("SELECT id FROM users WHERE role = 'ops' LIMIT 1").get()
  if (existing) return
  const login = (process.env.OPS_BOOTSTRAP_LOGIN || 'ops').trim() || 'ops'
  const password = (process.env.OPS_BOOTSTRAP_PASSWORD || 'ops123456').trim() || 'ops123456'
  const taken = db.prepare('SELECT id FROM users WHERE login = ?').get(login) as { id: string } | undefined
  const finalLogin = taken ? `${login}_admin` : login
  db.prepare(
    'INSERT INTO users (id, role, login, password_hash, grade, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(crypto.randomUUID(), 'ops', finalLogin, hashPasswordSync(password), null, null, Date.now())
}

function inviteCode() {
  return crypto.randomBytes(4).toString('hex')
}

export async function registerParent(
  db: DB,
  input: { login: string; password: string; agree: boolean },
) {
  if (!input.agree) throw new EduError('ROLE_AGREE_REQUIRED')
  const login = String(input.login || '').trim()
  const password = String(input.password || '')
  if (!login || password.length < 6) {
    throw new EduError('ROLE_BAD_CREDENTIALS', '请填写账号，密码至少 6 位', 422)
  }
  const exists = db.prepare('SELECT id FROM users WHERE login = ?').get(login)
  if (exists) throw new EduError('ROLE_LOGIN_TAKEN')
  const id = crypto.randomUUID()
  const now = Date.now()
  const passwordHash = await hashPassword(password)
  const tx = db.transaction(() => {
    db.prepare(
      'INSERT INTO users (id, role, login, password_hash, grade, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, 'parent', login, passwordHash, null, null, now)
    db.prepare('INSERT INTO consents (parent_id, accepted_at, text_version) VALUES (?, ?, ?)').run(
      id,
      now,
      CONSENT_VERSION,
    )
  })
  tx()
  const sid = createSession(db, id)
  return { parentId: id, token: sid, role: 'parent' as const }
}

export async function login(
  db: DB,
  input: { login: string; password: string; role?: EduRole | '' },
) {
  const loginName = String(input.login || '').trim()
  const password = String(input.password || '')
  const role = input.role ? String(input.role) : ''
  if (role && !ROLES.includes(role as EduRole)) {
    throw new EduError('ROLE_BAD_CREDENTIALS')
  }
  const row = (
    role
      ? db
          .prepare(
            'SELECT id, role, login, password_hash, grade, invite_code FROM users WHERE login = ? AND role = ?',
          )
          .get(loginName, role)
      : db.prepare('SELECT id, role, login, password_hash, grade, invite_code FROM users WHERE login = ?').get(loginName)
  ) as UserRow | undefined
  if (!row) throw new EduError('ROLE_BAD_CREDENTIALS')
  const ok = await verifyPassword(password, row.password_hash)
  if (!ok) throw new EduError('ROLE_BAD_CREDENTIALS')
  const sid = createSession(db, row.id)
  return { token: sid, role: row.role, userId: row.id }
}

export function listUsers(db: DB) {
  return db
    .prepare('SELECT id, role, login, grade, created_at FROM users ORDER BY created_at ASC')
    .all() as { id: string; role: EduRole; login: string; grade: string | null; created_at: number }[]
}

export async function createOpsUser(db: DB, input: { login: string; password: string }) {
  const login = String(input.login || '').trim()
  const password = String(input.password || '')
  if (!login || password.length < 6) {
    throw new EduError('ROLE_BAD_CREDENTIALS', '请填写账号，密码至少 6 位', 422)
  }
  const exists = db.prepare('SELECT id FROM users WHERE login = ?').get(login)
  if (exists) throw new EduError('ROLE_LOGIN_TAKEN')
  const id = crypto.randomUUID()
  const passwordHash = await hashPassword(password)
  db.prepare(
    'INSERT INTO users (id, role, login, password_hash, grade, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).run(id, 'ops', login, passwordHash, null, null, Date.now())
  return { id, login, role: 'ops' as const }
}

export async function createStudent(
  db: DB,
  parentId: string,
  input: { login: string; password: string; grade: string },
) {
  const existing = db.prepare('SELECT student_id FROM binds WHERE parent_id = ?').get(parentId)
  if (existing) throw new EduError('ROLE_SECOND_CHILD')
  const login = String(input.login || '').trim()
  const password = String(input.password || '')
  const grade = String(input.grade || '').trim()
  if (!login || password.length < 6) {
    throw new EduError('ROLE_BAD_CREDENTIALS', '请填写学生账号，密码至少 6 位', 422)
  }
  if (!['7', '8', '9'].includes(grade)) {
    throw new EduError('ROLE_BAD_CREDENTIALS', '年级须为七八九年级', 422)
  }
  const taken = db.prepare('SELECT id FROM users WHERE login = ?').get(login)
  if (taken) throw new EduError('ROLE_LOGIN_TAKEN')
  const id = crypto.randomUUID()
  const now = Date.now()
  const passwordHash = await hashPassword(password)
  const code = inviteCode()
  const tx = db.transaction(() => {
    db.prepare(
      'INSERT INTO users (id, role, login, password_hash, grade, invite_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, 'student', login, passwordHash, grade, code, now)
    db.prepare('INSERT INTO binds (parent_id, student_id, created_at) VALUES (?, ?, ?)').run(parentId, id, now)
  })
  tx()
  return { studentId: id, inviteCode: code }
}

export function bindByInviteCode(db: DB, parentId: string, code: string) {
  const existing = db.prepare('SELECT student_id FROM binds WHERE parent_id = ?').get(parentId)
  if (existing) throw new EduError('ROLE_SECOND_CHILD')
  const student = db
    .prepare('SELECT id FROM users WHERE invite_code = ? AND role = ?')
    .get(String(code || '').trim(), 'student') as { id: string } | undefined
  if (!student) throw new EduError('ROLE_BAD_CREDENTIALS', '邀请码无效', 422)
  const bound = db.prepare('SELECT parent_id FROM binds WHERE student_id = ?').get(student.id)
  if (bound) throw new EduError('ROLE_SECOND_CHILD', '该学生已绑定', 409)
  db.prepare('INSERT INTO binds (parent_id, student_id, created_at) VALUES (?, ?, ?)').run(
    parentId,
    student.id,
    Date.now(),
  )
  return { studentId: student.id }
}

export function parentBind(db: DB, parentId: string) {
  return db.prepare('SELECT student_id FROM binds WHERE parent_id = ?').get(parentId) as
    | { student_id: string }
    | undefined
}
