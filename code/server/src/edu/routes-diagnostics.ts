import type { Router } from 'express'
import type { DB } from '../db'
import { EduError, asyncRoute, sendEduOk } from './errors'
import { answerDiagnostic, getDiagnostic, startDiagnostic, submitDiagnostic } from './diagnostic'
import { requireEduRole } from './session'

export function mountDiagnosticRoutes(router: Router, db: DB) {
  const student = requireEduRole('student', db)

  router.post(
    '/api/edu/diagnostics',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, startDiagnostic(db, req.eduUser!.id, req.body || {}))
    }),
  )

  router.get(
    '/api/edu/diagnostics/:id',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, getDiagnostic(db, req.eduUser!.id, req.params.id))
    }),
  )

  router.post(
    '/api/edu/diagnostics/:id/answer',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, answerDiagnostic(db, req.eduUser!.id, req.params.id, req.body || {}))
    }),
  )

  router.post(
    '/api/edu/diagnostics/:id/submit',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, submitDiagnostic(db, req.eduUser!.id, req.params.id, req.body || {}))
    }),
  )

  router.post(
    '/api/edu/diagnostics/:id/skip',
    student,
    asyncRoute(async () => {
      throw new EduError('DIAG_SKIP_FORBIDDEN')
    }),
  )
}
