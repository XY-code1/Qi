import crypto from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import type { DB } from '../db'
import { EduError, sendEduError } from './errors'
import { playgroundParent, playgroundStudent } from './playground'

export const EDU_COOKIE = 'edu_sid'
const SESSION_MS = 7 * 24 * 3600 * 1000

export type EduRole = 'parent' | 'student' | 'ops'

export type EduUser = {
  id: string
  role: EduRole
  login: string
  grade: string | null
}

function cookieHeader(id: string, maxAgeSec: number) {
  return `${EDU_COOKIE}=${encodeURIComponent(id)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}`
}

export function readCookie(req: Request, name: string): string {
  const header = req.headers.cookie || ''
  for (const part of header.split(';')) {
    const trimmed = part.trim()
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    if (trimmed.slice(0, eq) === name) {
      return decodeURIComponent(trimmed.slice(eq + 1))
    }
  }
  return ''
}

export function createSession(db: DB, userId: string): string {
  const id = crypto.randomUUID()
  const now = Date.now()
  db.prepare(
    'INSERT INTO edu_sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(id, userId, now, now + SESSION_MS)
  return id
}

export function destroySession(db: DB, sessionId: string) {
  db.prepare('DELETE FROM edu_sessions WHERE id = ?').run(sessionId)
}

export function setSessionCookie(res: Response, sessionId: string) {
  res.setHeader('Set-Cookie', cookieHeader(sessionId, SESSION_MS / 1000))
}

export function clearSessionCookie(res: Response) {
  res.setHeader('Set-Cookie', cookieHeader('', 0))
}

export function loadEduUser(db: DB, req: Request): EduUser | null {
  const fromCookie = readCookie(req, EDU_COOKIE)
  const auth = req.headers.authorization || ''
  const fromBearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  const sid = fromCookie || fromBearer
  if (!sid) return null
  const row = db
    .prepare(
      `SELECT s.id AS sid, s.expires_at AS expires_at, u.id AS id, u.role AS role, u.login AS login, u.grade AS grade
       FROM edu_sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`,
    )
    .get(sid) as
    | { sid: string; expires_at: number; id: string; role: EduRole; login: string; grade: string | null }
    | undefined
  if (!row) return null
  if (row.expires_at < Date.now()) {
    destroySession(db, row.sid)
    return null
  }
  return { id: row.id, role: row.role, login: row.login, grade: row.grade }
}

export function requireEduAuth(db: DB) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = loadEduUser(db, req)
    if (!user) {
      sendEduError(res, 'AUTHZ_UNAUTHENTICATED')
      return
    }
    req.eduUser = user
    next()
  }
}

export function requireEduRole(role: EduRole, db?: DB) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.eduUser) {
      sendEduError(res, 'AUTHZ_UNAUTHENTICATED')
      return
    }
    if (req.eduUser.role === role) {
      next()
      return
    }
    if (db && req.eduUser.role === 'ops' && (role === 'student' || role === 'parent')) {
      const demo = role === 'student' ? playgroundStudent(db) : playgroundParent(db)
      req.eduUser = { id: demo.id, role, login: demo.login, grade: demo.grade }
      next()
      return
    }
    sendEduError(res, new EduError('AUTHZ_DENIED', '没有权限'))
  }
}
