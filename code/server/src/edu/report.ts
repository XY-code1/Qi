import crypto from 'node:crypto'
import type { DB } from '../db'
import { EduError } from './errors'

const LIST_LIMIT = 50

type ReportRow = {
  id: string
  parent_id: string
  student_id: string
  lesson_id: string
  created_at: number
  started_at: number
  ended_at: number | null
  duration_ms: number
  subject: string
  grade: string
  edition: string
  student_login: string
  kp_title: string
  status: string
  attempts: number
  correct: number
  weak_points: string
  summary: string
  protected: number
  off_topic: number
}

function likeNeedle(raw: string) {
  return `%${String(raw || '').trim().replace(/[%_\\]/g, '')}%`
}

function durationLabel(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const mm = String(Math.floor(total / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return `${mm}:${ss}`
}

function clock(ts: number | null) {
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function publicReport(row: ReportRow, seq?: number) {
  const item = {
    id: row.id,
    lessonId: row.lesson_id,
    createdAt: row.created_at,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    timeLabel: clock(row.ended_at || row.created_at),
    subject: row.subject,
    grade: row.grade,
    edition: row.edition,
    studentLogin: row.student_login,
    kpTitle: row.kp_title,
    durationMs: row.duration_ms,
    durationLabel: durationLabel(row.duration_ms),
    attempts: row.attempts,
    correct: row.correct,
    status: row.status,
    protected: Boolean(row.protected),
    offTopic: Boolean(row.off_topic),
    weakPoints: row.weak_points,
    summary: row.summary,
  }
  return seq != null ? { seq, ...item } : item
}

export function writeLessonReport(db: DB, lessonId: string) {
  const existing = db.prepare('SELECT id FROM reports WHERE lesson_id = ?').get(lessonId)
  if (existing) return
  const lesson = db
    .prepare(
      `SELECT id, student_id, subject, grade, completion, status, fail_reason, started_at, ended_at, state_json
       FROM lessons WHERE id = ?`,
    )
    .get(lessonId) as
    | {
        id: string
        student_id: string
        subject: string
        grade: string
        completion: string | null
        status: string
        fail_reason: string | null
        started_at: number
        ended_at: number | null
        state_json: string
      }
    | undefined
  if (!lesson) return
  const bind = db.prepare('SELECT parent_id FROM binds WHERE student_id = ?').get(lesson.student_id) as
    | { parent_id: string }
    | undefined
  if (!bind) return
  const student = db.prepare('SELECT login FROM users WHERE id = ?').get(lesson.student_id) as
    | { login: string }
    | undefined
  const stats = db
    .prepare(
      `SELECT COUNT(*) AS attempts, SUM(CASE WHEN correct = 1 THEN 1 ELSE 0 END) AS correct
       FROM attempts WHERE lesson_id = ?`,
    )
    .get(lessonId) as { attempts: number; correct: number }
  let attempts = stats.attempts || 0
  let correct = stats.correct || 0
  if (correct > attempts) correct = attempts

  let state: { kpId?: string | null; protectedHit?: boolean; offTopic?: boolean; emptyQuestion?: boolean; lastSpeak?: string } = {}
  try {
    state = JSON.parse(lesson.state_json || '{}')
  } catch {
    state = {}
  }
  const kp = state.kpId
    ? (db.prepare('SELECT title, edition FROM knowledge_points WHERE id = ?').get(state.kpId) as
        | { title: string; edition: string }
        | undefined)
    : (db
        .prepare('SELECT title, edition FROM knowledge_points WHERE subject = ? AND grade = ? LIMIT 1')
        .get(lesson.subject, lesson.grade) as { title: string; edition: string } | undefined)

  const safety = db
    .prepare(`SELECT COUNT(*) AS c FROM lesson_events WHERE lesson_id = ? AND type = 'safety'`)
    .get(lessonId) as { c: number }
  const off = db
    .prepare(`SELECT COUNT(*) AS c FROM lesson_events WHERE lesson_id = ? AND type = 'off_topic'`)
    .get(lessonId) as { c: number }
  const protectedHit = Boolean(state.protectedHit) || safety.c > 0
  const offTopic = Boolean(state.offTopic) || off.c > 0

  const endedAt = lesson.ended_at || Date.now()
  const durationMs = Math.max(0, endedAt - lesson.started_at)
  const unfinished = lesson.completion === 'unfinished' || lesson.status === 'failed' || durationMs < 30_000
  const emptyPractice = Boolean(state.emptyQuestion) || attempts === 0
  const status = unfinished || lesson.status === 'failed' ? 'unfinished' : 'done'

  let summary = String(state.lastSpeak || '').trim()
  if (unfinished || lesson.status === 'failed') {
    summary = '这节课未完成，没有掌握结论。'
  } else if (emptyPractice) {
    summary = '这节课主要完成了讲解。题库暂无足够练习，不能写成已经掌握。'
  } else {
    summary = `练习 ${attempts} 次，其中答对 ${correct} 次。${offTopic ? '课中曾短暂跑题后拉回。' : ''}`
  }
  if (/掌握优秀/.test(summary) && (emptyPractice || unfinished)) {
    summary = '这节课没有掌握结论。'
  }

  let weak = ''
  if (emptyPractice || attempts === 0) weak = '本题没有足够练习，不记掌握。'
  else if (correct < attempts) weak = kp?.title ? `${kp.title} 仍需巩固` : '部分题目答错，需复习。'
  else weak = '本次练习正确，可继续变式巩固。'

  db.prepare(
    `INSERT INTO reports (
       id, parent_id, student_id, lesson_id, created_at, started_at, ended_at, duration_ms,
       subject, grade, edition, student_login, kp_title, status, attempts, correct,
       weak_points, summary, protected, off_topic, payload_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    bind.parent_id,
    lesson.student_id,
    lesson.id,
    Date.now(),
    lesson.started_at,
    endedAt,
    durationMs,
    lesson.subject,
    lesson.grade,
    kp?.edition || '人教',
    student?.login || '',
    kp?.title || '',
    status,
    attempts,
    correct,
    weak,
    summary,
    protectedHit ? 1 : 0,
    offTopic ? 1 : 0,
    JSON.stringify({ failReason: lesson.fail_reason || null }),
  )
}

export function listReports(db: DB, parentId: string, query: { q?: string; cursor?: string; limit?: number }) {
  const limit = Math.min(Math.max(Number(query.limit) || LIST_LIMIT, 1), LIST_LIMIT)
  const q = String(query.q || '').trim()
  const cursor = String(query.cursor || '').trim()
  const params: unknown[] = [parentId]
  let where = 'parent_id = ?'
  if (q) {
    where += ' AND (subject LIKE ? OR kp_title LIKE ? OR student_login LIKE ?)'
    const needle = likeNeedle(q)
    params.push(needle, needle, needle)
  }
  if (cursor) {
    const [created, id] = cursor.split('_')
    const createdAt = Number(created)
    if (Number.isFinite(createdAt) && id) {
      where += ' AND (created_at < ? OR (created_at = ? AND id < ?))'
      params.push(createdAt, createdAt, id)
    }
  }
  const rows = db
    .prepare(
      `SELECT * FROM reports WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .all(...params, limit + 1) as ReportRow[]
  const hasMore = rows.length > limit
  const page = hasMore ? rows.slice(0, limit) : rows
  const last = page[page.length - 1]
  return {
    items: page.map((row, index) => publicReport(row, index + 1)),
    next: hasMore && last ? `${last.created_at}_${last.id}` : null,
  }
}

export function getReport(db: DB, parentId: string, reportId: string) {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(reportId) as ReportRow | undefined
  if (!row || row.parent_id !== parentId) throw new EduError('AUTHZ_DENIED', '报告不存在', 404)
  return publicReport(row)
}

export function latestReportContext(db: DB, parentId: string) {
  const row = db
    .prepare(`SELECT * FROM reports WHERE parent_id = ? ORDER BY created_at DESC LIMIT 1`)
    .get(parentId) as ReportRow | undefined
  if (!row) {
    return {
      hasReport: false,
      speak: '目前还没有上课记录。请如实说明，不要编造分数、排名或练习对错。',
    }
  }
  return {
    hasReport: true,
    speak: `根据最新报告：${row.student_login}，${row.grade} 年级「${row.subject} · ${row.kp_title || '本课'}」。练习 ${row.correct}/${row.attempts}，状态 ${row.status === 'done' ? '已完成' : '未完成'}。薄弱点：${row.weak_points}。总结：${row.summary}${row.protected ? ' 触发过内容保护（无危险原文）。' : ''}不要编造学校排名或额外分数。`,
  }
}
