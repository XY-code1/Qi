import crypto from 'node:crypto'
import type { DB } from '../db'
import { ValidationError } from '../live-service'
import { getMemoryConfig, wrapMemoryForInject } from './config'
import { completeSummary } from './llm'
import { parseSignalChat } from './parse-signal'
import type { MemorySubject, MemorySubjectType } from './subject'
import { parseMemorySubject } from './subject'

export interface MemorySettingsView {
  enabled: boolean
  autoInject: boolean
  summaryThreshold: number
}

interface SessionSubjectRow {
  id: string
  user_id: string
  memory_subject_type: string | null
  memory_subject_id: string | null
  title: string | null
  voice: string | null
  contact_id: string | null
}

export type MemoryJobKind = 'session_end' | 'rolling' | 'manual'

export interface MemoryJobRecord {
  id: string
  userId: string
  sessionId: string
  subjectType: string
  subjectId: string
  kind: MemoryJobKind
  status: string
  attempts: number
  lastError: string | null
  durationMs: number | null
  promptTokens: number | null
  completionTokens: number | null
}

export class MemoryService {
  private kickWorker: (() => void) | null = null

  constructor(private db: DB) {}

  bindWorker(kick: () => void) {
    this.kickWorker = kick
  }

  ingestSignal(sessionId: string, userId: string, direction: 'client' | 'upstream', raw: string) {
    const parsed = parseSignalChat(raw, direction)
    if (!parsed) return null
    return this.appendMessage({
      sessionId,
      userId,
      role: parsed.role,
      content: parsed.content,
      sourceEventId: parsed.sourceEventId,
      metadata: parsed.metadata,
    })
  }

  appendMessage(input: {
    sessionId: string
    userId: string
    role: 'user' | 'assistant' | 'system'
    content: string
    sourceEventId?: string | null
    metadata?: Record<string, unknown>
  }) {
    const settings = this.getSettings(input.userId)
    if (!settings.enabled) {
      console.info(`[memory] 跳过 无痕模式 session=${input.sessionId}`)
      return null
    }
    const session = this.loadSession(input.sessionId, input.userId)
    if (!session) {
      console.warn(`[memory] 落库跳过：会话不存在 session=${input.sessionId}`)
      return null
    }
    const subject = this.subjectOf(session)
    if (!subject) {
      console.warn(`[memory] 落库跳过：主体缺失 session=${input.sessionId}`)
      return null
    }
    const config = getMemoryConfig()
    const content = String(input.content || '').trim().slice(0, config.maxMessageChars)
    if (!content) return null

    const sourceEventId = input.sourceEventId ? String(input.sourceEventId).slice(0, 120) : null
    const attempts = config.writeRetryAttempts
    let lastError: unknown = null
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        const saved = this.writeMessageOnce({
          session,
          subject,
          role: input.role,
          content,
          sourceEventId,
          metadata: input.metadata || {},
          incrementalWindowMs: config.incrementalWindowMs,
        })
        if (saved.created) {
          console.info(
            `[memory] 落库 session=${input.sessionId} role=${input.role} subject=${subject.type}:${subject.id} chars=${content.length}`,
          )
          this.maybeEnqueueRolling(input.userId, input.sessionId, subject)
        }
        return saved.view
      } catch (error) {
        lastError = error
        console.warn(
          `[memory] 落库失败，重试 ${attempt}/${attempts} session=${input.sessionId}: ${(error as Error).message}`,
        )
      }
    }
    console.error(`[memory] 落库放弃 session=${input.sessionId}: ${(lastError as Error)?.message || lastError}`)
    return null
  }

  listMessages(userId: string, sessionId: string, limit = 200) {
    this.requireSession(userId, sessionId)
    const safeLimit = Math.max(1, Math.min(limit || 200, 500))
    const rows = this.db
      .prepare(
        `SELECT id, session_id, role, content, metadata, source_event_id, created_at
         FROM live_messages
         WHERE session_id = ? AND user_id = ?
         ORDER BY created_at ASC, id ASC
         LIMIT ?`,
      )
      .all(sessionId, userId, safeLimit) as any[]
    return rows.map(row => this.messageView(row))
  }

  listSessionsBySubject(userId: string, subjectType: string, subjectId: string, limit = 20) {
    const subject = parseMemorySubject(subjectType, subjectId)
    if (!subject) throw new ValidationError('记忆主体无效')
    const safeLimit = Math.max(1, Math.min(limit || 20, 50))
    const rows = this.db
      .prepare(
        `SELECT id, title, voice, contact_id, call_mode, status, memory_subject_type, memory_subject_id,
                created_at, started_at, ended_at, hangup_reason
         FROM live_sessions
         WHERE user_id = ? AND memory_subject_type = ? AND memory_subject_id = ?
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(userId, subject.type, subject.id, safeLimit) as any[]
    return rows.map(row => ({
      sessionId: row.id,
      title: row.title || '',
      voice: row.voice || '',
      contactId: row.contact_id,
      callMode: row.call_mode,
      status: row.status,
      subjectType: row.memory_subject_type,
      subjectId: row.memory_subject_id,
      createdAt: toIso(row.created_at),
      startedAt: toIso(row.started_at),
      endedAt: toIso(row.ended_at),
      hangupReason: row.hangup_reason,
    }))
  }

  getRollingMemory(userId: string, subjectType: string, subjectId: string) {
    const subject = parseMemorySubject(subjectType, subjectId)
    if (!subject) throw new ValidationError('记忆主体无效')
    const row = this.db
      .prepare(
        `SELECT * FROM memories
         WHERE user_id = ? AND subject_type = ? AND subject_id = ? AND type = 'rolling'
         ORDER BY version DESC, updated_at DESC
         LIMIT 1`,
      )
      .get(userId, subject.type, subject.id) as any
    return row ? this.memoryView(row) : null
  }

  listMemoryCards(userId: string) {
    const rows = this.db
      .prepare(
        `SELECT m.* FROM memories m
         INNER JOIN (
           SELECT subject_type, subject_id, MAX(version) AS version
           FROM memories
           WHERE user_id = ? AND type = 'rolling'
           GROUP BY subject_type, subject_id
         ) latest
           ON latest.subject_type = m.subject_type
          AND latest.subject_id = m.subject_id
          AND latest.version = m.version
         WHERE m.user_id = ? AND m.type = 'rolling'
         ORDER BY m.updated_at DESC`,
      )
      .all(userId, userId) as any[]
    return rows.map(row => this.memoryView(row))
  }

  updateMemory(userId: string, memoryId: string, body: Record<string, any>) {
    const row = this.requireMemory(userId, memoryId)
    const content = String(body.content || '').trim()
    if (!content) throw new ValidationError('记忆内容不能为空')
    const tokenCount = Math.max(1, Math.ceil(content.length / 4))
    this.db
      .prepare(
        `UPDATE memories
         SET content = ?, token_count = ?, status = 'ready', last_error = NULL, updated_at = ?
         WHERE id = ?`,
      )
      .run(content, tokenCount, Date.now(), row.id)
    console.info(`[memory] 编辑 id=${row.id} subject=${row.subject_type}:${row.subject_id} chars=${content.length}`)
    return this.memoryView(this.db.prepare(`SELECT * FROM memories WHERE id = ?`).get(row.id))
  }

  deleteMemory(userId: string, memoryId: string) {
    const row = this.requireMemory(userId, memoryId)
    this.db
      .prepare(
        `DELETE FROM memories
         WHERE user_id = ? AND subject_type = ? AND subject_id = ? AND type = 'rolling'`,
      )
      .run(userId, row.subject_type, row.subject_id)
    console.info(`[memory] 删除 rolling subject=${row.subject_type}:${row.subject_id} id=${row.id}`)
    return { deleted: true, id: row.id, subjectType: row.subject_type, subjectId: row.subject_id }
  }

  regenerateMemory(userId: string, memoryId: string) {
    const row = this.requireMemory(userId, memoryId)
    const sessions = this.listSessionsBySubject(userId, row.subject_type, row.subject_id, 1)
    const sessionId = sessions[0]?.sessionId
    if (!sessionId) throw new ValidationError('没有可摘要的会话')
    return this.enqueueSummary(userId, sessionId, 'manual', { force: true })
  }

  previewInject(userId: string, subjectType: string, subjectId: string) {
    const settings = this.getSettings(userId)
    const subject = parseMemorySubject(subjectType, subjectId)
    if (!subject) throw new ValidationError('记忆主体无效')
    const rolling = this.getRollingMemory(userId, subject.type, subject.id)
    const content = String(rolling?.content || '').trim()
    return {
      subjectType: subject.type,
      subjectId: subject.id,
      enabled: settings.enabled,
      autoInject: settings.autoInject,
      chars: content.length,
      preview: content.slice(0, 200),
      wrapped: settings.enabled ? wrapMemoryForInject(content) : '',
    }
  }

  getSettings(userId: string): MemorySettingsView {
    this.ensureSettings(userId)
    const row = this.db
      .prepare(`SELECT enabled, auto_inject, summary_threshold FROM memory_settings WHERE user_id = ?`)
      .get(userId) as { enabled: number; auto_inject: number; summary_threshold: number }
    return {
      enabled: Boolean(row.enabled),
      autoInject: Boolean(row.auto_inject),
      summaryThreshold: row.summary_threshold,
    }
  }

  updateSettings(userId: string, body: Record<string, any>) {
    this.ensureSettings(userId)
    const current = this.getSettings(userId)
    const config = getMemoryConfig()
    const enabled = 'enabled' in body ? toBool(body.enabled) : current.enabled
    const autoInject = 'autoInject' in body || 'auto_inject' in body
      ? toBool(body.autoInject ?? body.auto_inject)
      : current.autoInject
    const thresholdRaw = body.summaryThreshold ?? body.summary_threshold
    const summaryThreshold = thresholdRaw == null
      ? current.summaryThreshold
      : Math.max(4, Math.min(200, Number.parseInt(String(thresholdRaw), 10) || config.summaryThreshold))
    this.db
      .prepare(
        `UPDATE memory_settings
         SET enabled = ?, auto_inject = ?, summary_threshold = ?, updated_at = ?
         WHERE user_id = ?`,
      )
      .run(enabled ? 1 : 0, autoInject ? 1 : 0, summaryThreshold, Date.now(), userId)
    console.info(`[memory] 设置更新 user=${userId} enabled=${enabled} autoInject=${autoInject} threshold=${summaryThreshold}`)
    return this.getSettings(userId)
  }

  enqueueSummary(userId: string, sessionId: string, kind: MemoryJobKind, options: { force?: boolean } = {}) {
    const settings = this.getSettings(userId)
    if (!settings.enabled) {
      console.info(`[memory] 跳过摘要 无痕模式 session=${sessionId} kind=${kind}`)
      return null
    }
    const session = this.loadSession(sessionId, userId)
    if (!session) throw new ValidationError('Live 会话不存在或无权访问')
    const subject = this.subjectOf(session)
    if (!subject) throw new ValidationError('记忆主体无效')
    const dialogCount = this.countDialogMessages(sessionId, userId)
    if (dialogCount === 0) {
      if (options.force) throw new ValidationError('暂无对话可摘要')
      console.info(`[memory] 跳过摘要 无对话 session=${sessionId} kind=${kind}`)
      return null
    }
    if (!options.force) {
      const open = this.db
        .prepare(
          `SELECT id, status, kind FROM memory_jobs
           WHERE session_id = ? AND kind = ? AND status IN ('queued', 'running')
           ORDER BY created_at DESC LIMIT 1`,
        )
        .get(sessionId, kind) as { id: string } | undefined
      if (open) return this.jobView(this.db.prepare(`SELECT * FROM memory_jobs WHERE id = ?`).get(open.id))
    }
    const pending = this.db
      .prepare(
        `SELECT id FROM memory_jobs
         WHERE session_id = ? AND kind = ? AND status = 'pending'
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(sessionId, kind) as { id: string } | undefined
    const now = Date.now()
    if (pending && !options.force) {
      this.db
        .prepare(`UPDATE memory_jobs SET status = 'queued', updated_at = ? WHERE id = ?`)
        .run(now, pending.id)
      this.kickWorker?.()
      return this.jobView(this.db.prepare(`SELECT * FROM memory_jobs WHERE id = ?`).get(pending.id))
    }
    const id = crypto.randomUUID()
    this.db
      .prepare(
        `INSERT INTO memory_jobs (
           id, user_id, session_id, subject_type, subject_id, kind, status, attempts, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'queued', 0, ?, ?)`,
      )
      .run(id, userId, sessionId, subject.type, subject.id, kind, now, now)
    console.info(`[memory] 摘要入队 kind=${kind} session=${sessionId} job=${id} messages=${dialogCount}`)
    this.kickWorker?.()
    return this.jobView(this.db.prepare(`SELECT * FROM memory_jobs WHERE id = ?`).get(id))
  }

  getJob(userId: string, jobId: string) {
    const row = this.db.prepare(`SELECT * FROM memory_jobs WHERE id = ? AND user_id = ?`).get(jobId, userId) as any
    if (!row) throw new ValidationError('摘要任务不存在')
    return this.jobView(row)
  }

  listJobs(userId: string, sessionId: string) {
    this.requireSession(userId, sessionId)
    const rows = this.db
      .prepare(`SELECT * FROM memory_jobs WHERE session_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 20`)
      .all(sessionId, userId) as any[]
    return rows.map(row => this.jobView(row))
  }

  recoverInterruptedJobs() {
    this.db
      .prepare(`UPDATE memory_jobs SET status = 'queued', updated_at = ? WHERE status IN ('running', 'pending')`)
      .run(Date.now())
    const pending = this.db.prepare(`SELECT COUNT(*) AS count FROM memory_jobs WHERE status IN ('queued', 'pending')`).get() as { count: number }
    if (pending.count) console.info(`[memory] 恢复摘要任务 queued/pending=${pending.count}`)
    this.kickWorker?.()
  }

  claimNextJob(): MemoryJobRecord | null {
    const row = this.db
      .prepare(
        `SELECT * FROM memory_jobs WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1`,
      )
      .get() as any
    if (!row) return null
    this.db
      .prepare(`UPDATE memory_jobs SET status = 'running', updated_at = ? WHERE id = ? AND status = 'queued'`)
      .run(Date.now(), row.id)
    return this.jobView(row)
  }

  async runSummaryJob(job: MemoryJobRecord) {
    const settings = this.getSettings(job.userId)
    if (!settings.enabled) {
      throw new Error('无痕模式已开启')
    }
    const messages = this.listMessages(job.userId, job.sessionId, 500)
      .filter(item => item.role === 'user' || item.role === 'assistant')
    if (!messages.length) throw new ValidationError('暂无对话可摘要')
    const conversation = formatConversation(messages, getMemoryConfig().summaryMaxConversationChars)
    const old = this.getRollingMemory(job.userId, job.subjectType, job.subjectId)
    const result = await completeSummary(old?.content || '', conversation)
    this.persistSummaries(job, result.content, result.promptTokens + result.completionTokens)
    return result
  }

  finishJob(jobId: string, patch: {
    status: string
    attempts?: number
    durationMs?: number
    promptTokens?: number
    completionTokens?: number
    lastError?: string | null
  }) {
    const current = this.db.prepare(`SELECT attempts FROM memory_jobs WHERE id = ?`).get(jobId) as { attempts: number } | undefined
    this.db
      .prepare(
        `UPDATE memory_jobs
         SET status = ?,
             attempts = COALESCE(?, attempts),
             duration_ms = COALESCE(?, duration_ms),
             prompt_tokens = COALESCE(?, prompt_tokens),
             completion_tokens = COALESCE(?, completion_tokens),
             last_error = ?,
             updated_at = ?
         WHERE id = ?`,
      )
      .run(
        patch.status,
        patch.attempts ?? current?.attempts ?? null,
        patch.durationMs ?? null,
        patch.promptTokens ?? null,
        patch.completionTokens ?? null,
        patch.lastError ?? null,
        Date.now(),
        jobId,
      )
  }

  private persistSummaries(job: MemoryJobRecord, content: string, tokenCount: number) {
    const now = Date.now()
    const existingSession = this.db
      .prepare(
        `SELECT id, version FROM memories WHERE session_id = ? AND type = 'session' ORDER BY version DESC LIMIT 1`,
      )
      .get(job.sessionId) as { id: string; version: number } | undefined
    if (existingSession) {
      this.db
        .prepare(
          `UPDATE memories SET content = ?, token_count = ?, status = 'ready', last_error = NULL, updated_at = ?
           WHERE id = ?`,
        )
        .run(content, tokenCount, now, existingSession.id)
    } else {
      this.db
        .prepare(
          `INSERT INTO memories (
             id, user_id, subject_type, subject_id, session_id, content, type, token_count, version, status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, 'session', ?, 1, 'ready', ?, ?)`,
        )
        .run(crypto.randomUUID(), job.userId, job.subjectType, job.subjectId, job.sessionId, content, tokenCount, now, now)
    }

    const rolling = this.db
      .prepare(
        `SELECT id, version FROM memories
         WHERE user_id = ? AND subject_type = ? AND subject_id = ? AND type = 'rolling'
         ORDER BY version DESC LIMIT 1`,
      )
      .get(job.userId, job.subjectType, job.subjectId) as { id: string; version: number } | undefined
    const nextVersion = (rolling?.version || 0) + 1
    this.db
      .prepare(
        `INSERT INTO memories (
           id, user_id, subject_type, subject_id, session_id, content, type, token_count, version, status, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'rolling', ?, ?, 'ready', ?, ?)`,
      )
      .run(
        crypto.randomUUID(),
        job.userId,
        job.subjectType,
        job.subjectId,
        job.sessionId,
        content,
        tokenCount,
        nextVersion,
        now,
        now,
      )
  }

  private maybeEnqueueRolling(userId: string, sessionId: string, _subject: MemorySubject) {
    const settings = this.getSettings(userId)
    const count = this.countDialogMessages(sessionId, userId)
    if (count < settings.summaryThreshold) return
    if (count % settings.summaryThreshold !== 0) return
    try {
      this.enqueueSummary(userId, sessionId, 'rolling')
    } catch (error) {
      console.warn(`[memory] 阈值入队失败 session=${sessionId}: ${(error as Error).message}`)
    }
  }

  private countDialogMessages(sessionId: string, userId: string) {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS count FROM live_messages
         WHERE session_id = ? AND user_id = ? AND role IN ('user', 'assistant')`,
      )
      .get(sessionId, userId) as { count: number }
    return row.count
  }

  private jobView(row: any): MemoryJobRecord {
    return {
      id: row.id,
      userId: row.user_id,
      sessionId: row.session_id,
      subjectType: row.subject_type,
      subjectId: row.subject_id,
      kind: row.kind,
      status: row.status,
      attempts: row.attempts,
      lastError: row.last_error,
      durationMs: row.duration_ms,
      promptTokens: row.prompt_tokens,
      completionTokens: row.completion_tokens,
    }
  }

  private writeMessageOnce(input: {
    session: SessionSubjectRow
    subject: MemorySubject
    role: 'user' | 'assistant' | 'system'
    content: string
    sourceEventId: string | null
    metadata: Record<string, unknown>
    incrementalWindowMs: number
  }) {
    if (input.sourceEventId) {
      const exists = this.db
        .prepare(
          `SELECT id FROM live_messages WHERE session_id = ? AND source_event_id = ? LIMIT 1`,
        )
        .get(input.session.id, input.sourceEventId) as { id: string } | undefined
      if (exists) {
        return {
          view: this.messageView(this.db.prepare(`SELECT * FROM live_messages WHERE id = ?`).get(exists.id)),
          created: false,
        }
      }
    }

    const last = this.db
      .prepare(
        `SELECT id, role, content, created_at FROM live_messages
         WHERE session_id = ? ORDER BY created_at DESC, id DESC LIMIT 1`,
      )
      .get(input.session.id) as { id: string; role: string; content: string; created_at: number } | undefined

    if (last && last.role === input.role && last.content === input.content) {
      return {
        view: this.messageView(this.db.prepare(`SELECT * FROM live_messages WHERE id = ?`).get(last.id)),
        created: false,
      }
    }

    const now = Date.now()
    if (
      last
      && last.role === input.role
      && now - last.created_at <= input.incrementalWindowMs
      && isIncremental(last.content, input.content)
    ) {
      this.db
        .prepare(`UPDATE live_messages SET content = ?, metadata = ?, created_at = ? WHERE id = ?`)
        .run(input.content, JSON.stringify(input.metadata), now, last.id)
      return {
        view: this.messageView(this.db.prepare(`SELECT * FROM live_messages WHERE id = ?`).get(last.id)),
        created: false,
      }
    }

    const id = crypto.randomUUID()
    this.db
      .prepare(
        `INSERT INTO live_messages (
           id, session_id, user_id, subject_type, subject_id, role, content, metadata, source_event_id, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.session.id,
        input.session.user_id,
        input.subject.type,
        input.subject.id,
        input.role,
        input.content,
        JSON.stringify(input.metadata),
        input.sourceEventId,
        now,
      )

    if (input.role === 'user' && (!input.session.title || /^\S+ · \d{2}:\d{2}$/.test(input.session.title))) {
      const title = clipTitle(input.content)
      this.db.prepare(`UPDATE live_sessions SET title = ?, updated_at = ? WHERE id = ?`).run(title, now, input.session.id)
    }

    return {
      view: this.messageView(this.db.prepare(`SELECT * FROM live_messages WHERE id = ?`).get(id)),
      created: true,
    }
  }

  private ensureSettings(userId: string) {
    const exists = this.db.prepare(`SELECT user_id FROM memory_settings WHERE user_id = ?`).get(userId)
    if (exists) return
    const config = getMemoryConfig()
    this.db
      .prepare(
        `INSERT INTO memory_settings (user_id, enabled, auto_inject, summary_threshold, updated_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        userId,
        config.enabledDefault ? 1 : 0,
        config.autoInjectDefault ? 1 : 0,
        config.summaryThreshold,
        Date.now(),
      )
  }

  private loadSession(sessionId: string, userId: string) {
    return this.db
      .prepare(
        `SELECT id, user_id, memory_subject_type, memory_subject_id, title, voice, contact_id
         FROM live_sessions WHERE id = ? AND user_id = ?`,
      )
      .get(sessionId, userId) as SessionSubjectRow | undefined
  }

  private requireSession(userId: string, sessionId: string) {
    const row = this.loadSession(sessionId, userId)
    if (!row) throw new ValidationError('Live 会话不存在或无权访问')
    return row
  }

  private requireMemory(userId: string, memoryId: string) {
    const row = this.db
      .prepare(`SELECT * FROM memories WHERE id = ? AND user_id = ?`)
      .get(memoryId, userId) as any
    if (!row) throw new ValidationError('记忆不存在或无权访问')
    return row
  }

  private subjectOf(session: SessionSubjectRow): MemorySubject | null {
    return parseMemorySubject(session.memory_subject_type, session.memory_subject_id)
  }

  private messageView(row: any) {
    return {
      id: row.id,
      sessionId: row.session_id,
      role: row.role,
      content: row.content,
      metadata: parseJson(row.metadata),
      sourceEventId: row.source_event_id,
      createdAt: toIso(row.created_at),
    }
  }

  private memoryView(row: any) {
    return {
      id: row.id,
      subjectType: row.subject_type as MemorySubjectType,
      subjectId: row.subject_id,
      sessionId: row.session_id,
      content: row.content,
      type: row.type,
      tokenCount: row.token_count,
      version: row.version,
      status: row.status,
      lastError: row.last_error,
      createdAt: toIso(row.created_at),
      updatedAt: toIso(row.updated_at),
    }
  }
}

function formatConversation(messages: Array<{ role: string; content: string }>, maxChars: number) {
  const lines = messages.map(item => `${item.role === 'user' ? '用户' : '数字人'}：${item.content}`)
  let text = lines.join('\n')
  if (text.length <= maxChars) return text
  text = text.slice(text.length - maxChars)
  const cut = text.indexOf('\n')
  return cut > 0 ? text.slice(cut + 1) : text
}

function isIncremental(previous: string, next: string) {
  return next.startsWith(previous) || previous.startsWith(next)
}

function clipTitle(content: string) {
  const compact = content.replace(/\s+/g, ' ').trim()
  return compact.length > 24 ? `${compact.slice(0, 24)}…` : compact
}

function toBool(value: unknown) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  const text = String(value || '').trim().toLowerCase()
  return !['', '0', 'false', 'off', 'no'].includes(text)
}

function parseJson(raw: string | null | undefined) {
  try {
    return JSON.parse(raw || '{}')
  } catch {
    return {}
  }
}

function toIso(value: number | null | undefined) {
  if (!value) return null
  return new Date(value).toISOString()
}
