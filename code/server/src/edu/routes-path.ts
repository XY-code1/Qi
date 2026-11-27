import type { Router } from 'express'
import type { DB } from '../db'
import { parentBind } from './authz'
import { EduError, asyncRoute, sendEduOk } from './errors'
import { playgroundStudent } from './playground'
import { todayPath, weekPath } from './path-engine'
import { requireEduAuth, requireEduRole } from './session'

function actorStudentId(db: DB, user: { id: string; role: string }) {
  if (user.role === 'student') return user.id
  if (user.role === 'ops') return playgroundStudent(db).id
  const bind = parentBind(db, user.id)
  if (!bind) throw new EduError('ROLE_UNBOUND')
  return bind.student_id
}

export function mountPathRoutes(router: Router, db: DB) {
  const authed = requireEduAuth(db)
  const student = requireEduRole('student', db)

  router.get(
    '/api/edu/path/today',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, todayPath(db, req.eduUser!.id))
    }),
  )

  router.get(
    '/api/edu/path/week',
    authed,
    asyncRoute(async (req, res) => {
      sendEduOk(res, weekPath(db, actorStudentId(db, req.eduUser!)))
    }),
  )
}
