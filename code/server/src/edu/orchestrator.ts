import crypto from 'node:crypto'
import type { DB } from '../db'
import {
  drawByKp,
  getKnowledgePoint,
  getQuestion,
  publicQuestion,
  type BankQuestion,
} from './bank'
import { ensureClassroomSession } from './classroom-director'
import { inProgressDiag } from './diagnostic'
import { EduError } from './errors'
import { assertPhaseAdvanceAllowed, gradeViaGate, rebuildPathAfterLessonEnd } from './evidence-gate'
import { getMastery } from './mastery'
import { getPathItem, hasSubmittedDiag, markPathItem } from './path-engine'
import { writeLessonReport } from './report'
import { recordWrong } from './wrong-book'
import { safetyDigest, scanUtterance } from './safety'
import {
  answersMatch,
  hintSpeak,
  isOffTopic,
  praiseSpeak,
  pullBackSpeak,
  summarySpeak,
  teachingSpeak,
} from './tutor'

export const PHASES = ['idle', 'teaching', 'practice', 'summary', 'reporting', 'ended', 'failed'] as const
export type LessonPhase = (typeof PHASES)[number]
export type LessonStatus = 'in_progress' | 'ended' | 'failed'
const MIN_COMPLETE_MS = 30_000

type LessonState = {
  kpId: string | null
  askedIds: string[]
  currentQuestionId: string | null
  wrongCount: Record<string, number>
  revealed: Record<string, boolean>
  protectedHit: boolean
  offTopic: boolean
  lastSpeak: string
  emptyQuestion: boolean
  lastHint: string
  lastExplain: string
  lastCorrect: boolean | null
}

type LessonRow = {
  id: string
  student_id: string
  kind: string
  subject: string
  grade: string
  phase: LessonPhase
  status: LessonStatus
  completion: string | null
  live_session_id: string | null
  fail_reason: string | null
  current_question_id: string | null
  started_at: number
  ended_at: number | null
  state_json: string
  path_item_id: string | null
  kp_id: string | null
}

function emptyState(): LessonState {
  return {
    kpId: null,
    askedIds: [],
    currentQuestionId: null,
    wrongCount: {},
    revealed: {},
    protectedHit: false,
    offTopic: false,
    lastSpeak: '',
    emptyQuestion: false,
    lastHint: '',
    lastExplain: '',
    lastCorrect: null,
  }
}

function parseState(raw: string): LessonState {
  try {
    return { ...emptyState(), ...(JSON.parse(raw) as Partial<LessonState>) }
  } catch {
    return emptyState()
  }
}

function loadLesson(db: DB, id: string): LessonRow | null {
  return (
    (db
      .prepare(
        `SELECT id, student_id, kind, subject, grade, phase, status, completion, live_session_id,
                fail_reason, current_question_id, started_at, ended_at, state_json, path_item_id, kp_id
         FROM lessons WHERE id = ?`,
      )
      .get(id) as LessonRow | undefined) || null
  )
}

function activeLesson(db: DB, studentId: string): LessonRow | null {
  return (
    (db
      .prepare(
        `SELECT id, student_id, kind, subject, grade, phase, status, completion, live_session_id,
                fail_reason, current_question_id, started_at, ended_at, state_json, path_item_id, kp_id
         FROM lessons WHERE student_id = ? AND status = 'in_progress' LIMIT 1`,
      )
      .get(studentId) as LessonRow | undefined) || null
  )
}

function saveLesson(db: DB, row: LessonRow, state: LessonState) {
  db.prepare(
    `UPDATE lessons
     SET phase = ?, status = ?, completion = ?, live_session_id = ?, fail_reason = ?,
         current_question_id = ?, ended_at = ?, state_json = ?
     WHERE id = ?`,
  ).run(
    row.phase,
    row.status,
    row.completion,
    row.live_session_id,
    row.fail_reason,
    state.currentQuestionId,
    row.ended_at,
    JSON.stringify(state),
    row.id,
  )
}

function recordEvent(
  db: DB,
  lessonId: string,
  type: string,
  opts: { ok?: boolean; error?: string; digest?: string } = {},
) {
  db.prepare(
    `INSERT INTO lesson_events (id, lesson_id, at, type, ok, error_code, digest) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    lessonId,
    Date.now(),
    type,
    opts.ok === false ? 0 : 1,
    opts.error || null,
    opts.digest || null,
  )
}

function attemptStats(db: DB, lessonId: string) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS attempts, SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) AS correct
       FROM attempts WHERE lesson_id = ?`,
    )
    .get(lessonId) as { attempts: number; correct: number }
  return { attempts: row.attempts || 0, correct: row.correct || 0 }
}

function questionPayload(db: DB, state: LessonState) {
  if (!state.currentQuestionId) return null
  const q = getQuestion(db, state.currentQuestionId)
  return q ? publicQuestion(q) : null
}

export function lessonView(db: DB, row: LessonRow) {
  const state = parseState(row.state_json)
  const stats = attemptStats(db, row.id)
  return {
    lessonId: row.id,
    kind: row.kind,
    subject: row.subject,
    grade: row.grade,
    phase: row.phase,
    status: row.status,
    completion: row.completion,
    liveSessionId: row.live_session_id,
    failReason: row.fail_reason,
    pathItemId: row.path_item_id,
    kpId: row.kp_id,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    speak: state.lastSpeak,
    protected: state.protectedHit,
    offTopic: state.offTopic,
    emptyQuestion: state.emptyQuestion,
    hint: state.lastHint || null,
    explain: state.lastExplain || null,
    correct: state.lastCorrect,
    question: questionPayload(db, state),
    attempts: stats.attempts,
    correctCount: stats.correct,
    classroom: row.kind === 'student_lesson',
  }
}

export function requireOwnedLesson(db: DB, lessonId: string, studentId: string) {
  const row = loadLesson(db, lessonId)
  if (!row) throw new EduError('AUTHZ_DENIED', '课次不存在', 404)
  if (row.student_id !== studentId) throw new EduError('AUTHZ_DENIED')
  return row
}

export function createLesson(
  db: DB,
  studentId: string,
  input: { pathItemId?: string; subject?: string; grade?: string; markdown?: unknown; syllabus?: unknown; planText?: unknown },
) {
  if (input.markdown || input.syllabus || input.planText) throw new EduError('PATH_MARKDOWN_FORBIDDEN')
  const pathItemId = String(input.pathItemId || '').trim()
  if (!pathItemId) throw new EduError('PATH_ITEM_REQUIRED')

  const existing = activeLesson(db, studentId)
  if (existing) {
    throw new EduError('ORCH_CONCURRENT_LESSON', undefined, 409, {
      lessonId: existing.id,
      lesson: lessonView(db, existing),
    })
  }
  const busyDiag = inProgressDiag(db, studentId)
  if (busyDiag) throw new EduError('DIAG_IN_PROGRESS', undefined, 409, { attemptId: busyDiag.id })

  const item = getPathItem(db, pathItemId, studentId)
  if (item.status === 'done') throw new EduError('PATH_ITEM_REQUIRED', '本课已经完成')
  if (!hasSubmittedDiag(db, studentId, item.subject, item.grade)) throw new EduError('DIAG_REQUIRED')
  const kp = getKnowledgePoint(db, item.kpId)
  if (!kp) throw new EduError('GRAPH_NOT_FOUND')
  if (input.subject && String(input.subject) !== item.subject) throw new EduError('PATH_KP_MISMATCH')
  const state = emptyState()
  state.kpId = kp.id
  state.lastSpeak = teachingSpeak(kp, item.subject)
  const id = crypto.randomUUID()
  const now = Date.now()
  try {
    db.transaction(() => {
      markPathItem(db, item.id, 'in_lesson')
      db.prepare(
        `INSERT INTO lessons (
           id, student_id, kind, subject, grade, phase, status, completion,
           live_session_id, fail_reason, current_question_id, started_at, ended_at, state_json,
           path_item_id, kp_id
         ) VALUES (?, ?, 'student_lesson', ?, ?, 'teaching', 'in_progress', NULL, NULL, NULL, NULL, ?, NULL, ?, ?, ?)`,
      ).run(id, studentId, item.subject, item.grade, now, JSON.stringify(state), item.id, kp.id)
      recordEvent(db, id, 'phase', { digest: 'idle->teaching' })
      recordEvent(db, id, 'teach', { digest: `kp:${state.kpId || 'none'}` })
      ensureClassroomSession(db, id, false)
    })()
  } catch (err: any) {
    if (String(err?.message || '').includes('UNIQUE')) {
      const again = activeLesson(db, studentId)
      if (again) {
        throw new EduError('ORCH_CONCURRENT_LESSON', undefined, 409, {
          lessonId: again.id,
          lesson: lessonView(db, again),
        })
      }
    }
    throw err
  }
  const row = loadLesson(db, id)
  if (!row) throw new EduError('ORCH_TOOL_FAIL')
  return lessonView(db, row)
}

function difficultyPref(db: DB, studentId: string, kpId: string | null) {
  if (!kpId) return 'basic'
  const m = getMastery(db, studentId, kpId)
  if (m?.state === 'review') return 'practice'
  if (m?.state === 'mastered') return 'challenge'
  return 'basic'
}

function enterPractice(db: DB, row: LessonRow, state: LessonState) {
  const kpId = state.kpId || row.kp_id
  if (!kpId) throw new EduError('PATH_KP_MISMATCH')
  const q = drawByKp(db, kpId, difficultyPref(db, row.student_id, kpId), state.askedIds)
  if (!q) {
    state.emptyQuestion = true
    state.currentQuestionId = null
    state.lastSpeak = '本题库暂无练习题，我们先把讲解收一收，不能装成已经练完。'
    recordEvent(db, row.id, 'draw', { ok: false, error: 'ORCH_NO_QUESTION', digest: 'draw:empty' })
    throw new EduError('ORCH_NO_QUESTION')
  }
  state.emptyQuestion = false
  state.currentQuestionId = q.id
  state.askedIds = [...state.askedIds, q.id]
  state.lastHint = ''
  state.lastExplain = ''
  state.lastCorrect = null
  if (row.phase !== 'practice') {
    recordEvent(db, row.id, 'phase', { digest: `${row.phase}->practice` })
    row.phase = 'practice'
  }
  recordEvent(db, row.id, 'draw', { digest: `draw:${q.id}` })
  state.lastSpeak = `请看这道题：${q.stem}`
}

function gradeCurrent(db: DB, row: LessonRow, state: LessonState, value: string, standardAnswer?: string) {
  if (row.phase !== 'practice' || !state.currentQuestionId) {
    throw new EduError('ORCH_PHASE_INVALID', '现在还没有练习题')
  }
  const q = getQuestion(db, state.currentQuestionId)
  if (!q) throw new EduError('ORCH_NO_QUESTION')
  if (!String(q.answer || '').trim()) throw new EduError('ORCH_ANSWER_UNGROUNDED')
  const lessonKp = state.kpId || row.kp_id
  if (lessonKp && q.kp_id !== lessonKp) throw new EduError('QB2_WRONG_KP')
  if (standardAnswer != null && String(standardAnswer).trim() && normKey(String(standardAnswer)) !== normKey(q.answer)) {
    recordEvent(db, row.id, 'ungrounded', { ok: false, error: 'ORCH_ANSWER_UNGROUNDED', digest: `q:${q.id}` })
    throw new EduError('ORCH_ANSWER_UNGROUNDED')
  }
  const correct = answersMatch(q, value)
  const wrongs = state.wrongCount[q.id] || 0
  gradeViaGate(db, row.student_id, row.id, { kpId: q.kp_id, questionId: q.id, correct })
  if (correct) {
    state.lastCorrect = true
    state.lastHint = ''
    state.lastExplain = ''
    db.prepare(
      `INSERT INTO attempts (id, lesson_id, question_id, correct, at, hints_used) VALUES (?, ?, ?, 1, ?, ?)`,
    ).run(crypto.randomUUID(), row.id, q.id, Date.now(), wrongs)
    recordEvent(db, row.id, 'attempt', { digest: `q:${q.id}:ok` })
    const next = drawByKp(db, q.kp_id, difficultyPref(db, row.student_id, q.kp_id), state.askedIds)
    if (next && state.askedIds.length < 3) {
      state.lastSpeak = praiseSpeak(true)
      state.currentQuestionId = next.id
      state.askedIds = [...state.askedIds, next.id]
      recordEvent(db, row.id, 'draw', { digest: `draw:${next.id}` })
    } else {
      state.lastSpeak = praiseSpeak(false)
      state.currentQuestionId = null
    }
    return
  }
  const nextWrong = wrongs + 1
  state.wrongCount[q.id] = nextWrong
  state.lastCorrect = false
  db.prepare(
    `INSERT INTO attempts (id, lesson_id, question_id, correct, at, hints_used) VALUES (?, ?, ?, 0, ?, ?)`,
  ).run(crypto.randomUUID(), row.id, q.id, Date.now(), nextWrong)
  recordEvent(db, row.id, 'attempt', { digest: `q:${q.id}:miss:${nextWrong}` })
  recordWrong(db, row.student_id, q.id, q.kp_id, 'lesson')
  if (nextWrong <= 1) {
    state.lastHint = hintSpeak(q, nextWrong)
    state.lastExplain = ''
    state.lastSpeak = state.lastHint
    return
  }
  state.revealed[q.id] = true
  state.lastHint = hintSpeak(q, nextWrong)
  state.lastExplain = String(q.explain || '')
  state.lastSpeak = state.lastHint
}

function normKey(value: string) {
  return String(value || '').trim().replace(/\s+/g, '').toLowerCase()
}

function enterSummary(db: DB, row: LessonRow, state: LessonState, unfinished: boolean) {
  const stats = attemptStats(db, row.id)
  row.phase = 'summary'
  state.currentQuestionId = null
  state.lastSpeak = summarySpeak({
    attempts: stats.attempts,
    correct: stats.correct,
    unfinished,
    emptyPractice: state.emptyQuestion,
  })
  recordEvent(db, row.id, 'phase', { digest: `->summary` })
}

export function advanceLesson(
  db: DB,
  studentId: string,
  lessonId: string,
  body: Record<string, unknown>,
) {
  const outcome = db.transaction(() => {
    const row = requireOwnedLesson(db, lessonId, studentId)
    if (row.status !== 'in_progress') throw new EduError('ORCH_PHASE_INVALID', '这节课已经结束')
    const state = parseState(row.state_json)
    const type = String(body.type || body.event || '')
    const text = String(body.text || body.value || '')
    const viewOf = () => lessonView(db, { ...row, state_json: JSON.stringify(state) })

    if (type === 'utterance' || (type === '' && text && body.questionId == null)) {
      const hit = scanUtterance(text)
      if (hit) {
        state.protectedHit = true
        state.lastSpeak = hit.message
        recordEvent(db, row.id, 'safety', { ok: false, error: 'SAFE_HIT', digest: safetyDigest(hit) })
        saveLesson(db, row, state)
        return { view: { ...viewOf(), safety: hit } }
      }
      const kp = getKnowledgePoint(db, state.kpId || row.kp_id || '')
      if (isOffTopic(text, kp, row.subject)) {
        state.offTopic = true
        state.lastSpeak = pullBackSpeak(row.subject, kp?.title || '本课知识点')
        recordEvent(db, row.id, 'off_topic', { digest: 'off_topic' })
      } else if (row.phase === 'teaching') {
        state.lastSpeak = teachingSpeak(kp, row.subject)
      } else if (row.phase === 'practice' && state.currentQuestionId) {
        const q = getQuestion(db, state.currentQuestionId)
        if (q) gradeCurrent(db, row, state, text)
      }
      saveLesson(db, row, state)
      return { view: viewOf() }
    }

    if (type === 'start_practice') {
      try {
        assertPhaseAdvanceAllowed(db, studentId, lessonId, { phrase: '开始做题' })
        enterPractice(db, row, state)
      } catch (err) {
        saveLesson(db, row, state)
        if (err instanceof EduError) return { view: viewOf(), error: err }
        throw err
      }
      saveLesson(db, row, state)
      return { view: viewOf() }
    }

    if (type === 'answer') {
      const questionId = String(body.questionId || state.currentQuestionId || '')
      if (questionId && state.currentQuestionId && questionId !== state.currentQuestionId) {
        throw new EduError('ORCH_PHASE_INVALID', '请回答当前题目')
      }
      try {
        gradeCurrent(db, row, state, String(body.value ?? body.text ?? ''), body.standardAnswer as string | undefined)
      } catch (err) {
        saveLesson(db, row, state)
        if (err instanceof EduError) return { view: viewOf(), error: err }
        throw err
      }
      saveLesson(db, row, state)
      return { view: viewOf() }
    }

    if (type === 'start_summary' || type === 'summary_ack') {
      enterSummary(db, row, state, false)
      if (type === 'summary_ack') {
        row.phase = 'reporting'
        recordEvent(db, row.id, 'phase', { digest: 'summary->reporting' })
      }
      saveLesson(db, row, state)
      return { view: viewOf() }
    }

    throw new EduError('ORCH_PHASE_INVALID')
  })()
  if (outcome.error) throw outcome.error
  return outcome.view
}

export function failLesson(db: DB, lessonId: string, code: string, speak: string) {
  const row = loadLesson(db, lessonId)
  if (!row) return
  const state = parseState(row.state_json)
  row.phase = 'failed'
  row.status = 'failed'
  row.completion = 'unfinished'
  row.fail_reason = code
  row.ended_at = Date.now()
  state.lastSpeak = speak
  state.currentQuestionId = null
  recordEvent(db, lessonId, 'phase', { ok: false, error: code, digest: `->failed:${code}` })
  saveLesson(db, row, state)
  try {
    writeLessonReport(db, lessonId)
  } catch (err) {
    console.error('[edu] write report after fail', err instanceof Error ? err.message : err)
  }
}

export function attachLiveSession(db: DB, lessonId: string, liveSessionId: string | null) {
  db.prepare('UPDATE lessons SET live_session_id = ? WHERE id = ?').run(liveSessionId, lessonId)
}

export function endLesson(db: DB, studentId: string, lessonId: string) {
  return db.transaction(() => {
    const row = requireOwnedLesson(db, lessonId, studentId)
    if (row.status !== 'in_progress' && row.phase !== 'failed') {
      return lessonView(db, row)
    }
    const state = parseState(row.state_json)
    const duration = Date.now() - row.started_at
    const unfinished = duration < MIN_COMPLETE_MS || row.phase === 'failed'
    if (row.phase !== 'failed') {
      enterSummary(db, row, state, unfinished)
      row.phase = 'reporting'
      recordEvent(db, row.id, 'phase', { digest: 'summary->reporting' })
      row.phase = 'ended'
      row.status = 'ended'
      row.completion = unfinished ? 'unfinished' : 'done'
      recordEvent(db, row.id, 'phase', { digest: `reporting->ended:${row.completion}` })
    } else {
      row.status = 'failed'
      row.completion = 'unfinished'
    }
    row.ended_at = Date.now()
    state.currentQuestionId = null
    saveLesson(db, row, state)
    if (row.path_item_id) {
      markPathItem(db, row.path_item_id, 'done')
      try {
        rebuildPathAfterLessonEnd(db, row.student_id, row.id, row.subject, row.grade)
      } catch (err) {
        console.error('[edu] rebuild path after end', err instanceof Error ? err.message : err)
      }
    }
    try {
      writeLessonReport(db, row.id)
    } catch (err) {
      console.error('[edu] write report after end', err instanceof Error ? err.message : err)
    }
    return lessonView(db, { ...row, state_json: JSON.stringify(state) })
  })()
}

export function getLesson(db: DB, studentId: string, lessonId: string) {
  const row = requireOwnedLesson(db, lessonId, studentId)
  return lessonView(db, row)
}

const EVENT_LIST_LIMIT = 200

export function listLessonEvents(db: DB, studentId: string, lessonId: string) {
  requireOwnedLesson(db, lessonId, studentId)
  return db
    .prepare(
      `SELECT id, at, type, ok, error_code AS errorCode, digest
       FROM lesson_events WHERE lesson_id = ? ORDER BY at ASC LIMIT ?`,
    )
    .all(lessonId, EVENT_LIST_LIMIT)
}

export function studentHasActiveLesson(db: DB, studentId: string) {
  return Boolean(activeLesson(db, studentId))
}

export function parentChildBusy(db: DB, parentId: string) {
  const bind = db.prepare('SELECT student_id FROM binds WHERE parent_id = ?').get(parentId) as
    | { student_id: string }
    | undefined
  if (!bind) return false
  return studentHasActiveLesson(db, bind.student_id)
}

export type { BankQuestion }
