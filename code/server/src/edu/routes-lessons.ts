import type { Router } from 'express'
import type { DB } from '../db'
import type { LiveService } from '../live-service'
import { EduError, asyncRoute, sendEduOk } from './errors'
import {
  attachStudentLive,
  hangupLessonLive,
  lessonHeartbeat,
  lessonSignalTicket,
} from './live-bridge'
import {
  advanceLesson,
  createLesson,
  endLesson,
  getLesson,
  listLessonEvents,
  requireOwnedLesson,
} from './orchestrator'
import { requireEduRole } from './session'

function liveIdOrThrow(db: DB, studentId: string, lessonId: string) {
  const row = requireOwnedLesson(db, lessonId, studentId)
  if (!row.live_session_id) throw new EduError('DH_LIVE_CREATE_FAIL', '课堂尚未接通')
  return row.live_session_id
}

export function mountLessonRoutes(router: Router, db: DB, liveService: LiveService | null) {
  const student = requireEduRole('student', db)

  router.post(
    '/api/edu/lessons',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, createLesson(db, req.eduUser!.id, req.body || {}))
    }),
  )

  router.get(
    '/api/edu/lessons/:id',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, getLesson(db, req.eduUser!.id, req.params.id))
    }),
  )

  router.get(
    '/api/edu/lessons/:id/events',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, { items: listLessonEvents(db, req.eduUser!.id, req.params.id) })
    }),
  )

  router.post(
    '/api/edu/lessons/:id/advance',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, advanceLesson(db, req.eduUser!.id, req.params.id, req.body || {}))
    }),
  )

  router.post(
    '/api/edu/lessons/:id/end',
    student,
    asyncRoute(async (req, res) => {
      const view = endLesson(db, req.eduUser!.id, req.params.id)
      if (liveService && view.liveSessionId) {
        await hangupLessonLive(liveService, req.eduUser!.id, view.liveSessionId, 'user_end').catch(() => undefined)
      }
      sendEduOk(res, view)
    }),
  )

  router.post(
    '/api/edu/lessons/:id/live',
    student,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      sendEduOk(res, await attachStudentLive(db, liveService, req.eduUser!.id, req.params.id))
    }),
  )

  router.post(
    '/api/edu/lessons/:id/signal-ticket',
    student,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      const liveSessionId = liveIdOrThrow(db, req.eduUser!.id, req.params.id)
      sendEduOk(res, await lessonSignalTicket(liveService, req.eduUser!.id, liveSessionId))
    }),
  )

  router.post(
    '/api/edu/lessons/:id/heartbeat',
    student,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      const liveSessionId = liveIdOrThrow(db, req.eduUser!.id, req.params.id)
      sendEduOk(res, await lessonHeartbeat(liveService, req.eduUser!.id, liveSessionId, String(req.body?.networkType || '')))
    }),
  )

  router.post(
    '/api/edu/lessons/:id/hangup-live',
    student,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      const liveSessionId = liveIdOrThrow(db, req.eduUser!.id, req.params.id)
      sendEduOk(
        res,
        await hangupLessonLive(liveService, req.eduUser!.id, liveSessionId, String(req.body?.reason || 'user_end')),
      )
    }),
  )
}
