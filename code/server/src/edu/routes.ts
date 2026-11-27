import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Router } from 'express'
import type { DB } from '../db'
import type { LiveService } from '../live-service'
import {
  bindByInviteCode,
  createOpsUser,
  createStudent,
  listUsers,
  login,
  parentBind,
  registerParent,
} from './authz'
import { listSubjects } from './bank'
import { EduError, asyncRoute, sendEduOk } from './errors'
import { importCsv } from './import'
import { seedTeacherIfEmpty } from './live-bridge'
import { mountDiagnosticRoutes } from './routes-diagnostics'
import { mountGraphRoutes } from './routes-graph'
import { mountClassroomRoutes } from './routes-classroom'
import { mountLessonRoutes } from './routes-lessons'
import { mountParentRoutes } from './routes-parent'
import { mountPathRoutes } from './routes-path'
import { mountWrongRoutes } from './routes-wrong'
import {
  clearSessionCookie,
  destroySession,
  readCookie,
  requireEduAuth,
  requireEduRole,
  EDU_COOKIE,
  setSessionCookie,
} from './session'

const eduHere = path.dirname(fileURLToPath(import.meta.url))

export function buildEduRouter(db: DB, liveService: LiveService | null = null) {
  seedTeacherIfEmpty(db)
  const router = Router()
  const authed = requireEduAuth(db)

  router.post(
    '/api/edu/auth/register-parent',
    asyncRoute(async (req, res) => {
      const result = await registerParent(db, {
        login: req.body?.login,
        password: req.body?.password,
        agree: req.body?.agree === true,
      })
      setSessionCookie(res, result.token)
      sendEduOk(res, { parentId: result.parentId, token: result.token, role: result.role })
    }),
  )

  router.post(
    '/api/edu/auth/login',
    asyncRoute(async (req, res) => {
      const result = await login(db, {
        login: req.body?.login,
        password: req.body?.password,
        role: req.body?.role,
      })
      setSessionCookie(res, result.token)
      sendEduOk(res, { token: result.token, role: result.role })
    }),
  )

  router.post('/api/edu/auth/logout', (req, res) => {
    const sid = readCookie(req, EDU_COOKIE)
    if (sid) destroySession(db, sid)
    clearSessionCookie(res)
    sendEduOk(res, { ok: true })
  })

  router.get('/api/edu/auth/me', authed, (req, res) => {
    const user = req.eduUser!
    const bind =
      user.role === 'parent'
        ? parentBind(db, user.id)
        : user.role === 'student'
          ? db.prepare('SELECT parent_id FROM binds WHERE student_id = ?').get(user.id)
          : undefined
    let childLogin: string | null = null
    if (user.role === 'parent' && bind && 'student_id' in bind) {
      const child = db.prepare('SELECT login FROM users WHERE id = ?').get(bind.student_id) as { login: string } | undefined
      childLogin = child?.login || null
    }
    sendEduOk(res, {
      id: user.id,
      role: user.role,
      login: user.login,
      grade: user.grade,
      bound: Boolean(bind),
      childLogin,
    })
  })

  router.get('/api/edu/admin/users', authed, requireEduRole('ops'), (_req, res) => {
    sendEduOk(
      res,
      listUsers(db).map(row => ({
        id: row.id,
        login: row.login,
        role: row.role,
        grade: row.grade,
        createdAt: row.created_at,
      })),
    )
  })

  router.post(
    '/api/edu/admin/users',
    authed,
    requireEduRole('ops'),
    asyncRoute(async (req, res) => {
      sendEduOk(res, await createOpsUser(db, { login: req.body?.login, password: req.body?.password }))
    }),
  )

  router.post(
    '/api/edu/bind/create-student',
    authed,
    requireEduRole('parent', db),
    asyncRoute(async (req, res) => {
      const result = await createStudent(db, req.eduUser!.id, {
        login: req.body?.login,
        password: req.body?.password,
        grade: String(req.body?.grade ?? ''),
      })
      sendEduOk(res, result)
    }),
  )

  router.post(
    '/api/edu/bind/by-code',
    authed,
    requireEduRole('parent', db),
    asyncRoute(async (req, res) => {
      const result = bindByInviteCode(db, req.eduUser!.id, String(req.body?.code || ''))
      sendEduOk(res, result)
    }),
  )

  router.get('/api/edu/subjects', authed, (_req, res) => {
    sendEduOk(res, listSubjects(db))
  })

  router.get('/api/edu/import/template', authed, requireEduRole('parent', db), (_req, res) => {
    const file = path.join(eduHere, 'import-template.csv')
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', 'attachment; filename="edu-import-template.csv"')
    res.send(fs.readFileSync(file, 'utf8'))
  })

  router.post(
    '/api/edu/import',
    authed,
    requireEduRole('parent', db),
    asyncRoute(async (req, res) => {
      const text = typeof req.body?.csv === 'string' ? req.body.csv : ''
      if (!text.trim()) throw new EduError('TUTOR_NO_PACK', '请上传表格内容', 422)
      sendEduOk(res, importCsv(db, text))
    }),
  )

  mountGraphRoutes(router, db)
  mountDiagnosticRoutes(router, db)
  mountPathRoutes(router, db)
  mountWrongRoutes(router, db)
  mountClassroomRoutes(router, db)
  mountLessonRoutes(router, db, liveService)
  mountParentRoutes(router, db, liveService)

  return router
}

export function isEduPublicPath(apiPath: string) {
  return (
    apiPath === '/edu/auth/register-parent' ||
    apiPath === '/edu/auth/login' ||
    apiPath === '/edu/auth/logout'
  )
}
