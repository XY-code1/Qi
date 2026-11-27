import type { Router } from 'express'
import type { DB } from '../db'
import { EduError, asyncRoute, sendEduOk } from './errors'
import { listWrong, retryWrong } from './wrong-book'
import { requireEduRole } from './session'

export function mountWrongRoutes(router: Router, db: DB) {
  const student = requireEduRole('student', db)

  router.get(
    '/api/edu/wrong-book',
    student,
    asyncRoute(async (req, res) => {
      sendEduOk(res, listWrong(db, req.eduUser!.id, String(req.query.q || req.query.cursor || '')))
    }),
  )

  router.post(
    '/api/edu/wrong-book/:questionId/retry',
    student,
    asyncRoute(async (req, res) => {
      const generated = req.body?.generated === true || req.body?.variant === 'llm'
      if (generated) throw new EduError('QB2_LLM_VARIANT_FORBIDDEN')
      sendEduOk(
        res,
        retryWrong(db, req.eduUser!.id, req.params.questionId, String(req.body?.answer || req.body?.studentAnswer || '')),
      )
    }),
  )
}
