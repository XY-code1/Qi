import crypto from 'node:crypto'
import type { DB } from '../db'
import { EduError } from './errors'
import { getQuestion, publicQuestion } from './bank'
import { commitEvidence } from './evidence-gate'
import { answersMatch } from './tutor'

export function recordWrong(
  db: DB,
  studentId: string,
  questionId: string,
  kpId: string,
  source: 'diagnostic' | 'lesson',
) {
  db.prepare(
    `INSERT INTO wrong_items (id, student_id, question_id, kp_id, source, wrong_at, resolved_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL)`,
  ).run(crypto.randomUUID(), studentId, questionId, kpId, source, Date.now())
}

export function listWrong(db: DB, studentId: string, q = '') {
  const needle = String(q || '').trim()
  const rows = db
    .prepare(
      `SELECT w.id, w.question_id AS questionId, w.kp_id AS kpId, w.source, w.wrong_at AS wrongAt,
              kp.title AS kpTitle, kp.subject
       FROM wrong_items w
       JOIN knowledge_points kp ON kp.id = w.kp_id
       WHERE w.student_id = ? AND w.resolved_at IS NULL
         AND (? = '' OR kp.title LIKE ? OR kp.subject LIKE ?)
       ORDER BY w.wrong_at DESC LIMIT 50`,
    )
    .all(studentId, needle, `%${needle}%`, `%${needle}%`) as {
    id: string
    questionId: string
    kpId: string
    source: string
    wrongAt: number
    kpTitle: string
    subject: string
  }[]
  const items = rows.map((row, idx) => {
    const question = getQuestion(db, row.questionId)
    return {
      ...row,
      seq: idx + 1,
      sourceLabel: row.source === 'diagnostic' ? '诊断' : '课中',
      question: question ? publicQuestion(question) : null,
    }
  })
  return { items, next: null, openCount: items.length }
}

export function retryWrong(db: DB, studentId: string, questionId: string, answer: string) {
  const open = db
    .prepare(
      `SELECT id, kp_id AS kpId FROM wrong_items
       WHERE student_id = ? AND question_id = ? AND resolved_at IS NULL
       ORDER BY wrong_at DESC LIMIT 1`,
    )
    .get(studentId, questionId) as { id: string; kpId: string } | undefined
  if (!open) throw new EduError('QB2_NO_ITEM')
  const q = getQuestion(db, questionId)
  if (!q) throw new EduError('QB2_NO_ITEM')
  const correct = answersMatch(q, answer)
  commitEvidence(db, studentId, {
    want: 'mastery',
    pack: { kpId: q.kp_id, questionId, correct },
  })
  if (correct) {
    db.prepare('UPDATE wrong_items SET resolved_at = ? WHERE id = ?').run(Date.now(), open.id)
  }
  return { correct, resolved: correct, question: publicQuestion(q) }
}
