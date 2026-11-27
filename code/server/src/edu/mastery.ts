import crypto from 'node:crypto'
import type { DB } from '../db'
import { EduError } from './errors'

export type MasteryState = 'unlearned' | 'learning' | 'mastered' | 'review'

function now() {
  return Date.now()
}

export function getMastery(db: DB, studentId: string, kpId: string) {
  return db
    .prepare(
      `SELECT student_id AS studentId, kp_id AS kpId, state, consecutive_correct AS consecutiveCorrect, source, updated_at AS updatedAt
       FROM mastery WHERE student_id = ? AND kp_id = ?`,
    )
    .get(studentId, kpId) as
    | { studentId: string; kpId: string; state: MasteryState; consecutiveCorrect: number; source: string; updatedAt: number }
    | undefined
}

function write(
  db: DB,
  studentId: string,
  kpId: string,
  state: MasteryState,
  consecutive: number,
  source: string,
  questionId: string | null,
  correct: boolean | null,
  from: string | null,
) {
  db.prepare(
    `INSERT INTO mastery (student_id, kp_id, state, consecutive_correct, source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(student_id, kp_id) DO UPDATE SET
       state=excluded.state, consecutive_correct=excluded.consecutive_correct,
       source=excluded.source, updated_at=excluded.updated_at`,
  ).run(studentId, kpId, state, consecutive, source, now())
  db.prepare(
    `INSERT INTO mastery_events (id, student_id, kp_id, question_id, correct, from_state, to_state, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(crypto.randomUUID(), studentId, kpId, questionId, correct == null ? null : correct ? 1 : 0, from, state, now())
}

export function initFromDiagnostic(db: DB, studentId: string, kpId: string, state: MasteryState) {
  write(db, studentId, kpId, state, state === 'mastered' ? 2 : 0, 'diagnostic', null, null, null)
}

export function applyGrade(
  db: DB,
  studentId: string,
  input: { kpId: string; questionId: string; correct: boolean },
) {
  if (!input.questionId) throw new EduError('MAST_NO_EVIDENCE')
  const kp = db.prepare('SELECT id FROM knowledge_points WHERE id = ?').get(input.kpId) as { id: string } | undefined
  if (!kp) throw new EduError('MAST_UNKNOWN_KP')
  const cur = getMastery(db, studentId, input.kpId)
  const from = cur?.state || 'unlearned'
  let state: MasteryState = (cur?.state || 'unlearned') as MasteryState
  let streak = cur?.consecutiveCorrect || 0
  if (state === 'unlearned') state = 'learning'
  if (input.correct) {
    streak += 1
    if (streak >= 2) state = 'mastered'
    else if (state === 'mastered') state = 'mastered'
    else state = state === 'review' ? (streak >= 2 ? 'mastered' : 'review') : 'learning'
    if (state === 'review' && streak >= 2) state = 'mastered'
  } else {
    streak = 0
    if (from === 'mastered') state = 'review'
    else state = 'learning'
  }
  write(db, studentId, input.kpId, state, streak, 'lesson', input.questionId, input.correct, from)
  return { state, consecutiveCorrect: streak }
}

export function masterySummary(db: DB, studentId: string) {
  const subjects = ['语文', '数学', '英语']
  return subjects.map(subject => {
    const total = db
      .prepare('SELECT COUNT(*) AS c FROM knowledge_points WHERE subject = ? AND grade = \'7\'')
      .get(subject) as { c: number }
    const mastered = db
      .prepare(
        `SELECT COUNT(*) AS c FROM mastery m
         JOIN knowledge_points kp ON kp.id = m.kp_id
         WHERE m.student_id = ? AND kp.subject = ? AND m.state = 'mastered'`,
      )
      .get(studentId, subject) as { c: number }
    const next = db
      .prepare(
        `SELECT kp.title AS title FROM path_items pi
         JOIN learning_paths p ON p.id = pi.path_id
         JOIN knowledge_points kp ON kp.id = pi.kp_id
         WHERE p.student_id = ? AND p.subject = ? AND pi.status IN ('pending','in_lesson')
         ORDER BY pi.seq ASC LIMIT 1`,
      )
      .get(studentId, subject) as { title: string } | undefined
    return {
      subject,
      mastered: mastered.c,
      total: total.c,
      nextKpTitle: next?.title || null,
    }
  })
}
