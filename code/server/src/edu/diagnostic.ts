import crypto from 'node:crypto'
import type { DB } from '../db'
import { getQuestion, normalizeGrade, publicQuestion, type BankQuestion } from './bank'
import { assertGrade7Floors } from './content-pack'
import { EduError } from './errors'
import { initFromDiagnostic } from './mastery'
import { rebuildPath } from './path-engine'
import { answersMatch } from './tutor'
import { recordWrong } from './wrong-book'

type DiagRow = {
  id: string
  student_id: string
  subject: string
  grade: string
  status: string
  started_at: number
  submitted_at: number | null
  item_count: number
  correct_count: number | null
  chapter_gaps_json: string | null
}

function loadAttempt(db: DB, id: string): DiagRow | null {
  return (
    (db
      .prepare(
        `SELECT id, student_id, subject, grade, status, started_at, submitted_at, item_count, correct_count, chapter_gaps_json
         FROM diagnostic_attempts WHERE id = ?`,
      )
      .get(id) as DiagRow | undefined) || null
  )
}

function requireOwnedAttempt(db: DB, id: string, studentId: string) {
  const row = loadAttempt(db, id)
  if (!row) throw new EduError('AUTHZ_DENIED', '摸底不存在', 404)
  if (row.student_id !== studentId) throw new EduError('DIAG_NOT_STUDENT')
  return row
}

export function hasSubmittedDiag(db: DB, studentId: string, subject: string, grade: string) {
  const g = normalizeGrade(grade)
  const row = db
    .prepare(
      `SELECT id FROM diagnostic_attempts
       WHERE student_id = ? AND subject = ? AND grade = ? AND status = 'submitted' LIMIT 1`,
    )
    .get(studentId, subject, g) as { id: string } | undefined
  return Boolean(row)
}

export function inProgressDiag(db: DB, studentId: string) {
  return (
    (db
      .prepare(
        `SELECT id, subject FROM diagnostic_attempts WHERE student_id = ? AND status = 'in_progress' LIMIT 1`,
      )
      .get(studentId) as { id: string; subject: string } | undefined) || null
  )
}

function assemblePaper(db: DB, subject: string, grade: string): BankQuestion[] {
  const chapters = db
    .prepare(
      `SELECT id FROM knowledge_chapters WHERE subject = ? AND grade = ? ORDER BY seq ASC`,
    )
    .all(subject, grade) as { id: string }[]
  const picked: BankQuestion[] = []
  const seen = new Set<string>()
  const takeFrom = (kpId: string) => {
    const rows = db
      .prepare(
        `SELECT id, stem, choices_json, answer, explain, qtype, kp_id
         FROM questions WHERE kp_id = ? AND trim(answer) != '' ORDER BY difficulty ASC, id ASC`,
      )
      .all(kpId) as BankQuestion[]
    for (const q of rows) {
      if (seen.has(q.id)) continue
      seen.add(q.id)
      picked.push(q)
      return true
    }
    return false
  }
  for (const ch of chapters) {
    const kps = db
      .prepare('SELECT id FROM knowledge_points WHERE chapter_id = ?')
      .all(ch.id) as { id: string }[]
    for (const kp of kps) {
      takeFrom(kp.id)
      if (picked.length >= 12) break
    }
    if (picked.length >= 12) break
  }
  if (picked.length < 8) {
    const extra = db
      .prepare(
        `SELECT q.id, q.stem, q.choices_json, q.answer, q.explain, q.qtype, q.kp_id
         FROM questions q
         JOIN knowledge_points kp ON kp.id = q.kp_id
         WHERE kp.subject = ? AND kp.grade = ? AND trim(q.answer) != ''`,
      )
      .all(subject, grade) as BankQuestion[]
    for (const q of extra) {
      if (seen.has(q.id)) continue
      seen.add(q.id)
      picked.push(q)
      if (picked.length >= 12) break
    }
  }
  if (picked.length < 8) throw new EduError('DIAG_INSUFFICIENT_ITEMS')
  return picked.slice(0, 16)
}

function publicItems(db: DB, attemptId: string, review = false) {
  const rows = db
    .prepare(
      `SELECT seq, question_id AS questionId, kp_id AS kpId, chapter_id AS chapterId,
              student_answer AS studentAnswer, correct
       FROM diagnostic_items WHERE attempt_id = ? ORDER BY seq ASC`,
    )
    .all(attemptId) as {
    seq: number
    questionId: string
    kpId: string
    chapterId: string | null
    studentAnswer: string | null
    correct: number | null
  }[]
  return rows.map(row => {
    const q = getQuestion(db, row.questionId)
    const pub = q ? publicQuestion(q) : { id: row.questionId, stem: '', choices: [], qtype: 'choice' }
    const ch = row.chapterId
      ? (db.prepare('SELECT title FROM knowledge_chapters WHERE id = ?').get(row.chapterId) as { title: string } | undefined)
      : undefined
    const item: Record<string, unknown> = {
      seq: row.seq,
      questionId: pub.id,
      stem: pub.stem,
      choices: pub.choices,
      qtype: pub.qtype,
      kpId: row.kpId,
      chapterTitle: ch?.title || '',
      answered: Boolean(row.studentAnswer),
    }
    if (review) {
      item.correct = row.correct === 1
      item.explain = q?.explain || ''
    }
    return item
  })
}

export function startDiagnostic(db: DB, studentId: string, input: { subject?: string; grade?: string; skip?: unknown }) {
  if (input.skip === true || input.skip === 'true') throw new EduError('DIAG_SKIP_FORBIDDEN')
  const subject = String(input.subject || '').trim()
  const grade = normalizeGrade(String(input.grade || ''))
  if (!subject || !grade) throw new EduError('DIAG_NO_PACK', '请选择年级和学科')
  if (grade !== '7') throw new EduError('DIAG_NO_PACK')
  assertGrade7Floors(db, subject, grade)
  const busy = db
    .prepare(`SELECT id FROM lessons WHERE student_id = ? AND status = 'in_progress' LIMIT 1`)
    .get(studentId) as { id: string } | undefined
  if (busy) throw new EduError('ORCH_CONCURRENT_LESSON', undefined, 409, { lessonId: busy.id })
  if (hasSubmittedDiag(db, studentId, subject, grade)) throw new EduError('DIAG_ALREADY_DONE')
  const open = inProgressDiag(db, studentId)
  if (open) {
    throw new EduError('DIAG_IN_PROGRESS', undefined, 409, { attemptId: open.id })
  }
  const paper = assemblePaper(db, subject, grade)
  const id = crypto.randomUUID()
  const now = Date.now()
  db.transaction(() => {
    db.prepare(
      `INSERT INTO diagnostic_attempts
         (id, student_id, subject, grade, status, started_at, submitted_at, item_count, correct_count, chapter_gaps_json)
       VALUES (?, ?, ?, ?, 'in_progress', ?, NULL, ?, NULL, NULL)`,
    ).run(id, studentId, subject, grade, now, paper.length)
    const ins = db.prepare(
      `INSERT INTO diagnostic_items (attempt_id, seq, question_id, kp_id, chapter_id, student_answer, correct)
       VALUES (?, ?, ?, ?, ?, NULL, NULL)`,
    )
    paper.forEach((q, idx) => {
      const kp = db.prepare('SELECT chapter_id FROM knowledge_points WHERE id = ?').get(q.kp_id) as
        | { chapter_id: string | null }
        | undefined
      ins.run(id, idx + 1, q.id, q.kp_id, kp?.chapter_id || null)
    })
  })()
  const items = publicItems(db, id)
  return { attemptId: id, itemCount: items.length, items, currentSeq: 1 }
}

export function getDiagnostic(db: DB, studentId: string, attemptId: string) {
  const row = requireOwnedAttempt(db, attemptId, studentId)
  const review = row.status === 'submitted'
  const items = publicItems(db, attemptId, review)
  const answered = items.filter(i => i.answered).length
  return {
    attemptId: row.id,
    subject: row.subject,
    grade: row.grade,
    status: row.status,
    itemCount: row.item_count,
    currentSeq: Math.min(answered + 1, row.item_count),
    answered,
    items,
    correctCount: review ? row.correct_count : undefined,
  }
}

export function answerDiagnostic(
  db: DB,
  studentId: string,
  attemptId: string,
  input: { seq?: number; studentAnswer?: string; skip?: unknown },
) {
  if (input.skip === true) throw new EduError('DIAG_SKIP_FORBIDDEN')
  const row = requireOwnedAttempt(db, attemptId, studentId)
  if (row.status !== 'in_progress') throw new EduError('DIAG_ALREADY_DONE')
  const seq = Number(input.seq)
  const answer = String(input.studentAnswer || '').trim()
  if (!seq) throw new EduError('DIAG_UNGROUNDED', '请作答', 422)
  if (!answer) throw new EduError('DIAG_UNGROUNDED', '请作答', 422)
  const item = db
    .prepare('SELECT question_id FROM diagnostic_items WHERE attempt_id = ? AND seq = ?')
    .get(attemptId, seq) as { question_id: string } | undefined
  if (!item) throw new EduError('DIAG_UNGROUNDED', '题目不存在', 422)
  db.prepare('UPDATE diagnostic_items SET student_answer = ? WHERE attempt_id = ? AND seq = ?').run(
    answer,
    attemptId,
    seq,
  )
  const nextSeq = seq < row.item_count ? seq + 1 : null
  return { nextSeq, saved: true }
}

export function submitDiagnostic(db: DB, studentId: string, attemptId: string, body: { skip?: unknown } = {}) {
  if (body.skip === true) throw new EduError('DIAG_SKIP_FORBIDDEN')
  return db.transaction(() => {
    const row = requireOwnedAttempt(db, attemptId, studentId)
    if (row.status === 'submitted') {
      return { attemptId, correctCount: row.correct_count || 0, masteryInit: true, pathReady: true }
    }
    if (row.status !== 'in_progress') throw new EduError('DIAG_ALREADY_DONE')
    const items = db
      .prepare(
        `SELECT seq, question_id AS questionId, kp_id AS kpId, student_answer AS studentAnswer
         FROM diagnostic_items WHERE attempt_id = ? ORDER BY seq ASC`,
      )
      .all(attemptId) as { seq: number; questionId: string; kpId: string; studentAnswer: string | null }[]
    let correctCount = 0
    const byKp = new Map<string, { total: number; correct: number }>()
    for (const item of items) {
      const q = getQuestion(db, item.questionId)
      if (!q || !String(q.answer || '').trim()) throw new EduError('DIAG_UNGROUNDED')
      const ok = item.studentAnswer ? answersMatch(q, item.studentAnswer) : false
      if (ok) correctCount += 1
      db.prepare('UPDATE diagnostic_items SET correct = ? WHERE attempt_id = ? AND seq = ?').run(
        ok ? 1 : 0,
        attemptId,
        item.seq,
      )
      const acc = byKp.get(item.kpId) || { total: 0, correct: 0 }
      acc.total += 1
      if (ok) acc.correct += 1
      byKp.set(item.kpId, acc)
      if (!ok) recordWrong(db, studentId, item.questionId, item.kpId, 'diagnostic')
    }
    const allKps = db
      .prepare('SELECT id FROM knowledge_points WHERE subject = ? AND grade = ?')
      .all(row.subject, row.grade) as { id: string }[]
    for (const kp of allKps) {
      const acc = byKp.get(kp.id)
      if (!acc) initFromDiagnostic(db, studentId, kp.id, 'unlearned')
      else if (acc.correct === acc.total && acc.total > 0) initFromDiagnostic(db, studentId, kp.id, 'mastered')
      else initFromDiagnostic(db, studentId, kp.id, 'learning')
    }
    const masteredInit = [...byKp.values()].filter(v => v.correct === v.total && v.total > 0).length
    db.prepare(
      `UPDATE diagnostic_attempts
       SET status = 'submitted', submitted_at = ?, correct_count = ?, chapter_gaps_json = ?
       WHERE id = ?`,
    ).run(Date.now(), correctCount, JSON.stringify({ masteredInit }), attemptId)
    rebuildPath(db, studentId, row.subject, row.grade)
    return {
      attemptId,
      correctCount,
      itemCount: row.item_count,
      masteredInit,
      pendingKps: allKps.length - masteredInit,
      masteryInit: true,
      pathReady: true,
    }
  })()
}
