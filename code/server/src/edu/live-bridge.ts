import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { loadConfig } from '../config'
import type { DB } from '../db'
import { isTerminalStatus, type LiveService } from '../live-service'
import { UpstreamError } from '../upstream'
import { parentBind } from './authz'
import { getKnowledgePoint } from './bank'
import { EduError } from './errors'
import { attachLiveSession, getLesson, parentChildBusy, requireOwnedLesson } from './orchestrator'
import { latestReportContext } from './report'
import { teachingSpeak } from './tutor'

const STUDENT_KIND = 'student_lesson'
const PARENT_KIND = 'parent_consult'

const DEFAULT_IMAGE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="640" viewBox="0 0 512 640">
      <rect width="512" height="640" fill="#12364a"/>
      <circle cx="256" cy="248" r="120" fill="rgba(255,255,255,0.18)"/>
      <text x="256" y="272" text-anchor="middle" font-size="96" fill="#e8f1ff" font-family="sans-serif">启</text>
      <text x="256" y="560" text-anchor="middle" font-size="28" fill="#c9d6e5" font-family="sans-serif">启明老师</text>
    </svg>`.trim(),
  )

function insertTemplate(
  db: DB,
  row: { id: string; kind: string; name: string; persona: string; greeting: string },
) {
  const exists = db.prepare('SELECT id FROM teacher_templates WHERE kind = ?').get(row.kind)
  if (exists) return
  db.prepare(
    `INSERT INTO teacher_templates (id, kind, name, persona, image_uri, voice, greeting, call_mode)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(row.id, row.kind, row.name, row.persona, DEFAULT_IMAGE, 'Tina', row.greeting, 'video')
}

export function seedTeacherIfEmpty(db: DB) {
  insertTemplate(db, {
    id: 'tmpl-qiming-student',
    kind: STUDENT_KIND,
    name: '启明老师',
    persona:
      '你是启明老师，面向初中生讲解。语气清楚、鼓励，句子短。只根据给定讲稿与题库作答，不编造标准答案，不讨论危险话题。',
    greeting: '同学你好，我是启明老师，我们开始上课。',
  })
  insertTemplate(db, {
    id: 'tmpl-qiming-parent',
    kind: PARENT_KIND,
    name: '启明老师',
    persona:
      '你是启明老师，面向家长做家校沟通。只根据已落库的学情报告说明事实，不编造分数、排名或没有发生过的课堂内容。没有报告时明确说还没有上课记录。',
    greeting: '家长您好，我是启明老师，我们可以根据已有学情交流。',
  })
  hydrateTeacherPhotos(db)
}

function findTeacherPhotoFile() {
  const names = ['teacher-qiming.jpg', 'teacher-qiming.png']
  const dirs = [
    loadConfig().dataDir,
    path.resolve(process.cwd(), 'web/public'),
    path.resolve(process.cwd(), '../web/public'),
    path.resolve(process.cwd(), 'public'),
  ]
  for (const dir of dirs) {
    for (const name of names) {
      const file = path.join(dir, name)
      if (fs.existsSync(file)) return file
    }
  }
  return null
}

function hydrateTeacherPhotos(db: DB) {
  const file = findTeacherPhotoFile()
  if (!file) return
  const mime = file.endsWith('.png') ? 'image/png' : 'image/jpeg'
  const uri = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`
  db.prepare(`UPDATE teacher_templates SET image_uri = ? WHERE kind IN (?, ?)`).run(uri, STUDENT_KIND, PARENT_KIND)
}

function templateFor(db: DB, kind: string) {
  return db
    .prepare(
      `SELECT id, kind, name, persona, image_uri, voice, greeting, call_mode
       FROM teacher_templates WHERE kind = ? LIMIT 1`,
    )
    .get(kind) as
    | {
        id: string
        kind: string
        name: string
        persona: string
        image_uri: string
        voice: string | null
        greeting: string | null
        call_mode: string
      }
    | undefined
}

export function upstreamConfigured() {
  const cfg = loadConfig().upstream
  return Boolean(cfg.apiKey && cfg.baseUrl)
}

function liveStillJoinable(status: unknown) {
  const s = String(status || '').toLowerCase()
  return Boolean(s) && !isTerminalStatus(s) && s !== 'ending'
}

export async function attachStudentLive(db: DB, liveService: LiveService, studentId: string, lessonId: string) {
  seedTeacherIfEmpty(db)
  const row = requireOwnedLesson(db, lessonId, studentId)
  if (row.kind !== STUDENT_KIND) throw new EduError('AUTHZ_DENIED')
  if (row.status !== 'in_progress') throw new EduError('ORCH_PHASE_INVALID', '这节课已经结束')
  if (row.live_session_id) {
    try {
      const live = await liveService.getSession(studentId, row.live_session_id, false)
      if (liveStillJoinable(live.status)) {
        return { ...getLesson(db, studentId, lessonId), live }
      }
    } catch (err) {
      console.error('[edu] reuse live failed', err instanceof Error ? err.message : err)
    }
    await liveService.hangup(studentId, row.live_session_id, 'replace_stale').catch(() => undefined)
    attachLiveSession(db, lessonId, null)
  }

  const tmpl = templateFor(db, STUDENT_KIND)
  if (!tmpl || !tmpl.image_uri) {
    throw new EduError('DH_TEMPLATE_MISSING')
  }
  if (!upstreamConfigured()) {
    throw new EduError('DH_UPSTREAM_UNCONFIGURED')
  }

  const kp = getKnowledgePoint(db, row.kp_id || '')
  const script = teachingSpeak(kp, row.subject)
  const persona = `${tmpl.persona}\n本课学科：${row.subject}。讲稿如下，讲解时以此为准：\n${script}`
  try {
    const live = await liveService.createSession(studentId, {
      callMode: tmpl.call_mode || 'video',
      persona,
      imageUri: tmpl.image_uri,
      voice: tmpl.voice || '',
      greetingInstruction: tmpl.greeting || '',
      knowledgeTitle: kp?.title || row.subject,
      knowledgeText: script,
      enableTranscription: true,
    })
    attachLiveSession(db, lessonId, String(live.sessionId))
    return { ...getLesson(db, studentId, lessonId), live }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[edu] attachStudentLive', message)
    const unconfigured = err instanceof UpstreamError && /未配置/.test(message)
    const code = unconfigured ? 'DH_UPSTREAM_UNCONFIGURED' : 'DH_LIVE_CREATE_FAIL'
    throw new EduError(code, '老师暂时无法上课', undefined, { detail: message.slice(0, 240) })
  }
}

export async function lessonSignalTicket(liveService: LiveService, studentId: string, liveSessionId: string) {
  return liveService.createSignalTicket(studentId, liveSessionId)
}

export async function lessonHeartbeat(
  liveService: LiveService,
  studentId: string,
  liveSessionId: string,
  networkType: string,
) {
  return liveService.heartbeat(studentId, liveSessionId, networkType)
}

export async function hangupLessonLive(liveService: LiveService, studentId: string, liveSessionId: string, reason: string) {
  return liveService.hangup(studentId, liveSessionId, reason)
}

function consultView(row: {
  id: string
  parent_id: string
  student_id: string
  live_session_id: string | null
  status: string
  fail_reason: string | null
  started_at: number
  ended_at: number | null
  speak: string
}) {
  return {
    consultId: row.id,
    kind: PARENT_KIND,
    liveSessionId: row.live_session_id,
    status: row.status,
    failReason: row.fail_reason,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    speak: row.speak,
  }
}

function loadConsult(db: DB, id: string) {
  return db
    .prepare(
      `SELECT id, parent_id, student_id, live_session_id, status, fail_reason, started_at, ended_at, speak
       FROM consults WHERE id = ?`,
    )
    .get(id) as
    | {
        id: string
        parent_id: string
        student_id: string
        live_session_id: string | null
        status: string
        fail_reason: string | null
        started_at: number
        ended_at: number | null
        speak: string
      }
    | undefined
}

export function requireOwnedConsult(db: DB, consultId: string, parentId: string) {
  const row = loadConsult(db, consultId)
  if (!row || row.parent_id !== parentId) throw new EduError('AUTHZ_DENIED', '咨询不存在', 404)
  return row
}

export async function startParentConsult(db: DB, liveService: LiveService, parentId: string) {
  seedTeacherIfEmpty(db)
  const bind = parentBind(db, parentId)
  if (!bind) throw new EduError('ROLE_UNBOUND')
  if (parentChildBusy(db, parentId)) throw new EduError('ORCH_PARENT_CHILD_BUSY')

  const ctx = latestReportContext(db, parentId)
  const id = crypto.randomUUID()
  const now = Date.now()
  db.prepare(
    `INSERT INTO consults (id, parent_id, student_id, live_session_id, status, fail_reason, started_at, ended_at, speak)
     VALUES (?, ?, ?, NULL, 'in_progress', NULL, ?, NULL, ?)`,
  ).run(id, parentId, bind.student_id, now, ctx.speak)

  const tmpl = templateFor(db, PARENT_KIND)
  if (!tmpl || !tmpl.image_uri) {
    db.prepare(`UPDATE consults SET status = 'failed', fail_reason = ?, ended_at = ?, speak = ? WHERE id = ?`).run(
      'DH_TEMPLATE_MISSING',
      Date.now(),
      '老师暂时无法接通。',
      id,
    )
    throw new EduError('DH_TEMPLATE_MISSING', undefined, undefined, { consultId: id })
  }
  if (!upstreamConfigured()) {
    db.prepare(`UPDATE consults SET status = 'failed', fail_reason = ?, ended_at = ?, speak = ? WHERE id = ?`).run(
      'DH_UPSTREAM_UNCONFIGURED',
      Date.now(),
      '老师暂时无法接通。',
      id,
    )
    throw new EduError('DH_UPSTREAM_UNCONFIGURED', '老师暂时无法接通', undefined, { consultId: id })
  }

  const persona = `${tmpl.persona}\n家校上下文：\n${ctx.speak}`
  try {
    const live = await liveService.createSession(parentId, {
      callMode: tmpl.call_mode || 'video',
      persona,
      imageUri: tmpl.image_uri,
      voice: tmpl.voice || '',
      greetingInstruction: ctx.hasReport ? tmpl.greeting || '' : '请明确告诉家长：目前还没有上课记录。',
      knowledgeTitle: '家校学情',
      knowledgeText: ctx.speak,
      enableTranscription: true,
    })
    db.prepare('UPDATE consults SET live_session_id = ? WHERE id = ?').run(String(live.sessionId), id)
    const row = loadConsult(db, id)!
    return { ...consultView(row), live }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[edu] startParentConsult', message)
    const unconfigured = err instanceof UpstreamError && /未配置/.test(message)
    const code = unconfigured ? 'DH_UPSTREAM_UNCONFIGURED' : 'DH_LIVE_CREATE_FAIL'
    db.prepare(`UPDATE consults SET status = 'failed', fail_reason = ?, ended_at = ?, speak = ? WHERE id = ?`).run(
      code,
      Date.now(),
      '老师暂时无法接通。',
      id,
    )
    throw new EduError(code, '老师暂时无法接通', undefined, { consultId: id, detail: message.slice(0, 240) })
  }
}

export function getConsult(db: DB, parentId: string, consultId: string) {
  return consultView(requireOwnedConsult(db, consultId, parentId))
}

export async function hangupConsult(db: DB, liveService: LiveService, parentId: string, consultId: string, reason: string) {
  const row = requireOwnedConsult(db, consultId, parentId)
  if (row.live_session_id) {
    await liveService.hangup(parentId, row.live_session_id, reason).catch(() => undefined)
  }
  db.prepare(`UPDATE consults SET status = 'ended', ended_at = COALESCE(ended_at, ?) WHERE id = ?`).run(Date.now(), consultId)
  return getConsult(db, parentId, consultId)
}

