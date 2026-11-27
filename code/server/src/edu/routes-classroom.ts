import type { NextFunction, Request, Response, Router } from 'express'
import type { DB } from '../db'
import { advanceBoardStep, getBoardForLesson } from './board-engine'
import { getClassroom } from './classroom-director'
import { commitEvidence, type EvidencePack, type EvidenceWant } from './evidence-gate'
import { EduError, asyncRoute, sendEduError, sendEduOk } from './errors'
import { advanceLesson, requireOwnedLesson } from './orchestrator'
import { requireEduRole } from './session'
import { classifyUtterance } from './talk-classifier'

function denyParentClassroom(req: Request) {
  if (req.eduUser?.role === 'parent') throw new EduError('ROOM_PARENT_FORBIDDEN')
}

export function mountClassroomRoutes(router: Router, db: DB) {
  const studentOnly = requireEduRole('student', db)
  const student = (req: Request, res: Response, next: NextFunction) => {
    if (req.eduUser?.role === 'parent') {
      sendEduError(res, new EduError('ROOM_PARENT_FORBIDDEN'))
      return
    }
    return studentOnly(req, res, next)
  }

  router.get(
    '/api/edu/lessons/:id/board',
    student,
    asyncRoute(async (req, res) => {
      denyParentClassroom(req)
      const overlay = req.query.overlay === '1' || req.query.overlay === 'true' || req.body?.overlay === true
      sendEduOk(res, getBoardForLesson(db, req.eduUser!.id, req.params.id, { overlay }))
    }),
  )

  router.post(
    '/api/edu/lessons/:id/board/advance',
    student,
    asyncRoute(async (req, res) => {
      denyParentClassroom(req)
      sendEduOk(res, advanceBoardStep(db, req.eduUser!.id, req.params.id))
    }),
  )

  router.get(
    '/api/edu/lessons/:id/classroom',
    student,
    asyncRoute(async (req, res) => {
      denyParentClassroom(req)
      sendEduOk(
        res,
        getClassroom(db, req.eduUser.id, req.params.id, {
          simFail: req.query.sim === 'fail' || req.query.visual === 'fail',
          lookback: req.query.visual === 'lookback' || req.query.pose === 'lookback',
        }),
      )
    }),
  )

  router.post(
    '/api/edu/lessons/:id/evidence/commit',
    student,
    asyncRoute(async (req, res) => {
      const lessonId = req.params.id
      requireOwnedLesson(db, lessonId, req.eduUser!.id)
      const want = String(req.body?.want || '') as EvidenceWant
      if (want !== 'phase' && want !== 'mastery' && want !== 'path' && want !== 'grade') {
        throw new EduError('EVID_INSUFFICIENT')
      }
      const pack = (req.body?.pack || {}) as EvidencePack
      sendEduOk(res, commitEvidence(db, req.eduUser!.id, { lessonId, want, pack }))
    }),
  )

  router.post(
    '/api/edu/lessons/:id/utterances',
    student,
    asyncRoute(async (req, res) => {
      denyParentClassroom(req)
      const lessonId = req.params.id
      const text = String(req.body?.text || req.body?.utterance || '')
      const classified = classifyUtterance(db, req.eduUser!.id, lessonId, text, {
        requestedPathItemId: req.body?.pathItemId ? String(req.body.pathItemId) : undefined,
      })
      if (classified.replyMode === 'grade') {
        const view = advanceLesson(db, req.eduUser!.id, lessonId, {
          type: 'answer',
          value: text,
        })
        sendEduOk(res, { ...classified, lesson: view })
        return
      }
      sendEduOk(res, classified)
    }),
  )
}
