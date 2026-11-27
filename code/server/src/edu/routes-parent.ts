import type { Router } from 'express'
import type { DB } from '../db'
import type { LiveService } from '../live-service'
import { EduError, asyncRoute, sendEduOk } from './errors'
import {
  getConsult,
  hangupConsult,
  lessonHeartbeat,
  lessonSignalTicket,
  requireOwnedConsult,
  startParentConsult,
} from './live-bridge'
import { getReport, listReports } from './report'
import { requireEduRole } from './session'

export function mountParentRoutes(router: Router, db: DB, liveService: LiveService | null) {
  const parent = requireEduRole('parent', db)

  router.get(
    '/api/edu/reports',
    parent,
    asyncRoute(async (req, res) => {
      sendEduOk(
        res,
        listReports(db, req.eduUser!.id, {
          q: String(req.query.q || ''),
          cursor: String(req.query.cursor || ''),
          limit: Number(req.query.limit) || 50,
        }),
      )
    }),
  )

  router.get(
    '/api/edu/reports/:id',
    parent,
    asyncRoute(async (req, res) => {
      sendEduOk(res, getReport(db, req.eduUser!.id, req.params.id))
    }),
  )

  router.post(
    '/api/edu/consult',
    parent,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      sendEduOk(res, await startParentConsult(db, liveService, req.eduUser!.id))
    }),
  )

  router.get(
    '/api/edu/consult/:id',
    parent,
    asyncRoute(async (req, res) => {
      const view = getConsult(db, req.eduUser!.id, req.params.id) as Record<string, unknown>
      if (liveService && view.liveSessionId) {
        view.live = await liveService.getSession(req.eduUser!.id, String(view.liveSessionId), false)
      }
      sendEduOk(res, view)
    }),
  )

  router.post(
    '/api/edu/consult/:id/signal-ticket',
    parent,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      const row = requireOwnedConsult(db, req.params.id, req.eduUser!.id)
      if (!row.live_session_id) throw new EduError('DH_LIVE_CREATE_FAIL', '咨询尚未接通')
      sendEduOk(res, await lessonSignalTicket(liveService, req.eduUser!.id, row.live_session_id))
    }),
  )

  router.post(
    '/api/edu/consult/:id/heartbeat',
    parent,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      const row = requireOwnedConsult(db, req.params.id, req.eduUser!.id)
      if (!row.live_session_id) throw new EduError('DH_LIVE_CREATE_FAIL', '咨询尚未接通')
      sendEduOk(res, await lessonHeartbeat(liveService, req.eduUser!.id, row.live_session_id, String(req.body?.networkType || '')))
    }),
  )

  router.post(
    '/api/edu/consult/:id/hangup',
    parent,
    asyncRoute(async (req, res) => {
      if (!liveService) throw new EduError('DH_LIVE_CREATE_FAIL')
      sendEduOk(
        res,
        await hangupConsult(db, liveService, req.eduUser!.id, req.params.id, String(req.body?.reason || 'user_end')),
      )
    }),
  )
}
