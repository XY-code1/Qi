import type { Router } from 'express'
import type { DB } from '../db'
import { subjectFloor } from './content-pack'
import { EduError, asyncRoute, sendEduOk } from './errors'
import { getGraph } from './graph'
import { masterySummary } from './mastery'
import { parentBind } from './authz'
import { playgroundStudent } from './playground'
import { requireEduAuth } from './session'

function actorStudentId(db: DB, user: { id: string; role: string }) {
  if (user.role === 'student') return user.id
  if (user.role === 'ops') return playgroundStudent(db).id
  const bind = parentBind(db, user.id)
  if (!bind) throw new EduError('ROLE_UNBOUND')
  return bind.student_id
}

export function mountGraphRoutes(router: Router, db: DB) {
  const authed = requireEduAuth(db)

  router.get(
    '/api/edu/graph',
    authed,
    asyncRoute(async (req, res) => {
      const subject = String(req.query.subject || '')
      const grade = String(req.query.grade || '')
      if (!subject || !grade) throw new EduError('GRAPH_NOT_FOUND', '请选择学科和年级')
      sendEduOk(res, getGraph(db, subject, grade))
    }),
  )

  router.get(
    '/api/edu/content/status',
    authed,
    asyncRoute(async (req, res) => {
      const subject = String(req.query.subject || '')
      const grade = String(req.query.grade || '')
      if (!subject || !grade) throw new EduError('CURR_BELOW_FLOOR', '请选择学科和年级')
      sendEduOk(res, subjectFloor(db, subject, grade))
    }),
  )

  router.get(
    '/api/edu/mastery',
    authed,
    asyncRoute(async (req, res) => {
      const studentId = actorStudentId(db, req.eduUser!)
      sendEduOk(res, { bySubject: masterySummary(db, studentId) })
    }),
  )
}
