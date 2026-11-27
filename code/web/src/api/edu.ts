export class EduApiError extends Error {
  code: string
  status: number
  extra: Record<string, unknown>
  constructor(message: string, code: string, status: number, extra: Record<string, unknown> = {}) {
    super(message)
    this.code = code
    this.status = status
    this.extra = extra
  }
}

type EduOptions = {
  method?: string
  body?: unknown
}

export async function eduApi<T = unknown>(path: string, options: EduOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  let body: BodyInit | undefined
  if (options.body !== undefined) {
    body = JSON.stringify(options.body)
    headers['Content-Type'] = 'application/json'
  }
  const response = await fetch(path, {
    method: options.method || (body != null ? 'POST' : 'GET'),
    headers,
    body,
    credentials: 'include',
  })
  let payload: any = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  if (!response.ok) {
    const err = payload?.error || {}
    const extra = { ...err }
    delete extra.code
    delete extra.message
    throw new EduApiError(
      err.message || `请求失败（HTTP ${response.status}）`,
      err.code || 'AUTHZ_DENIED',
      response.status,
      extra,
    )
  }
  return payload as T
}

export type EduRole = 'parent' | 'student' | 'ops'

export type EduMe = {
  id: string
  role: EduRole
  login: string
  grade: string | null
  bound: boolean
  childLogin: string | null
}

let meCache: EduMe | undefined
let meInflight: Promise<EduMe> | null = null

export function clearEduMeCache() {
  meCache = undefined
  meInflight = null
}

export function eduLogin(login: string, password: string, role?: EduRole) {
  const body: { login: string; password: string; role?: EduRole } = { login, password }
  if (role) body.role = role
  clearEduMeCache()
  return eduApi<{ token: string; role: EduRole }>('/api/edu/auth/login', { body })
}

export function eduRegisterParent(login: string, password: string, agree: boolean) {
  clearEduMeCache()
  return eduApi<{ parentId: string; token: string; role: 'parent' }>('/api/edu/auth/register-parent', {
    body: { login, password, agree },
  })
}

export function eduLogout() {
  return eduApi<{ ok: boolean }>('/api/edu/auth/logout', { method: 'POST' }).finally(() => {
    clearEduMeCache()
  })
}

export function eduMe(force = false) {
  if (!force && meCache) return Promise.resolve(meCache)
  if (!force && meInflight) return meInflight
  meInflight = eduApi<EduMe>('/api/edu/auth/me')
    .then(data => {
      meCache = data
      return data
    })
    .catch(err => {
      meCache = undefined
      throw err
    })
    .finally(() => {
      meInflight = null
    })
  return meInflight
}

export function eduAdminUsers() {
  return eduApi<
    { id: string; login: string; role: EduRole; grade: string | null; createdAt: number }[]
  >('/api/edu/admin/users')
}

export function eduCreateOps(login: string, password: string) {
  return eduApi<{ id: string; login: string; role: 'ops' }>('/api/edu/admin/users', {
    body: { login, password },
  })
}

export function eduCreateStudent(login: string, password: string, grade: string) {
  return eduApi<{ studentId: string; inviteCode: string }>('/api/edu/bind/create-student', {
    body: { login, password, grade },
  })
}

export function eduBindByCode(code: string) {
  return eduApi<{ studentId: string }>('/api/edu/bind/by-code', { body: { code } })
}

export type EduSubject = {
  subject: string
  ready: boolean
  questionCount: number
  title?: string
}

export function eduSubjects() {
  return eduApi<EduSubject[]>('/api/edu/subjects')
}

export type EduQuestion = {
  id: string
  stem: string
  choices: string[]
  qtype: string
}

export type EduLesson = {
  lessonId: string
  kind: string
  subject: string
  grade: string
  phase: string
  status: string
  completion: string | null
  liveSessionId: string | null
  failReason: string | null
  startedAt: number
  endedAt: number | null
  speak: string
  protected: boolean
  offTopic: boolean
  emptyQuestion: boolean
  hint: string | null
  explain: string | null
  correct: boolean | null
  question: EduQuestion | null
  attempts: number
  correctCount: number
  classroom?: boolean
  live?: import('../types').LiveSession
  safety?: { hit: boolean; category: string; message: string }
}

export function eduCreateLesson(pathItemId: string, extra: { subject?: string; grade?: string } = {}) {
  return eduApi<EduLesson>('/api/edu/lessons', { body: { pathItemId, ...extra } })
}

export type EduBoard = {
  steps: Array<{ id: string; seq: number; body: string }>
  currentStepId: string | null
  revealed: string[]
  currentBody?: string | null
  empty: boolean
  code: string | null
}

export function eduGetBoard(id: string) {
  return eduApi<EduBoard>(`/api/edu/lessons/${encodeURIComponent(id)}/board`)
}

export function eduAdvanceBoard(id: string) {
  return eduApi<EduBoard>(`/api/edu/lessons/${encodeURIComponent(id)}/board/advance`, { method: 'POST' })
}

export type EduClassroom = {
  ready: boolean
  pose: string
  failCode: string | null
  renderer: string
  live: boolean
  scriptStepId?: string | null
}

export function eduGetClassroom(id: string, query = '') {
  const q = query ? (query.startsWith('?') ? query : `?${query}`) : ''
  return eduApi<EduClassroom>(`/api/edu/lessons/${encodeURIComponent(id)}/classroom${q}`)
}

export type EduTalk = {
  label: string
  replyMode: string
  scriptStepId?: string | null
  speakSourceId?: string | null
  speak: string
  pathItemId?: string
  changedMastery?: number
  changedPath?: number
  code?: string | null
  lesson?: EduLesson
}

export function eduPostUtterance(id: string, text: string) {
  return eduApi<EduTalk>(`/api/edu/lessons/${encodeURIComponent(id)}/utterances`, { body: { text } })
}

export function eduCommitEvidence(id: string, want: string, pack: Record<string, unknown>) {
  return eduApi(`/api/edu/lessons/${encodeURIComponent(id)}/evidence/commit`, { body: { want, pack } })
}

export type EduPathItem = {
  pathItemId: string
  kpId: string
  title: string
  subject: string
  grade: string
  dueDate: string
  status: string
  seq: number
}

export function eduToday() {
  return eduApi<{ items: EduPathItem[]; date: string; needDiag: boolean }>('/api/edu/path/today')
}

export function eduWeek() {
  return eduApi<{
    days: Array<{ date: string; today: boolean; items: EduPathItem[] }>
    needDiag: boolean
  }>('/api/edu/path/week')
}

export function eduMastery() {
  return eduApi<{
    bySubject: Array<{ subject: string; mastered: number; total: number; nextKpTitle: string | null }>
  }>('/api/edu/mastery')
}

export function eduGraph(subject: string, grade: string) {
  return eduApi<{ chapters: Array<{ id: string; title: string; kps: Array<{ id: string; title: string }> }> }>(
    `/api/edu/graph?subject=${encodeURIComponent(subject)}&grade=${encodeURIComponent(grade)}`,
  )
}

export function eduContentStatus(subject: string, grade: string) {
  return eduApi<{ ok: boolean; chapters: number; kps: number; minItems: number }>(
    `/api/edu/content/status?subject=${encodeURIComponent(subject)}&grade=${encodeURIComponent(grade)}`,
  )
}

export type EduDiagItem = {
  seq: number
  questionId: string
  stem: string
  choices: string[]
  qtype: string
  kpId: string
  chapterTitle: string
  answered: boolean
  correct?: boolean
  explain?: string
}

export type EduDiag = {
  attemptId: string
  itemCount: number
  items: EduDiagItem[]
  currentSeq?: number
  answered?: number
  status?: string
  subject?: string
  grade?: string
  correctCount?: number
  masteredInit?: number
  pendingKps?: number
  masteryInit?: boolean
  pathReady?: boolean
}

export function eduStartDiag(subject: string, grade: string) {
  return eduApi<EduDiag>('/api/edu/diagnostics', { body: { subject, grade } })
}

export function eduGetDiag(id: string) {
  return eduApi<EduDiag>(`/api/edu/diagnostics/${encodeURIComponent(id)}`)
}

export function eduAnswerDiag(id: string, seq: number, studentAnswer: string) {
  return eduApi<{ nextSeq: number | null }>(`/api/edu/diagnostics/${encodeURIComponent(id)}/answer`, {
    body: { seq, studentAnswer },
  })
}

export function eduSubmitDiag(id: string) {
  return eduApi<EduDiag>(`/api/edu/diagnostics/${encodeURIComponent(id)}/submit`, { method: 'POST', body: {} })
}

export type EduWrongItem = {
  id: string
  seq: number
  questionId: string
  kpId: string
  source: string
  sourceLabel: string
  kpTitle: string
  subject: string
  question: EduQuestion | null
}

export function eduWrongBook(q = '') {
  const query = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
  return eduApi<{ items: EduWrongItem[]; next: string | null; openCount: number }>(`/api/edu/wrong-book${query}`)
}

export function eduRetryWrong(questionId: string, answer: string) {
  return eduApi<{ correct: boolean; resolved: boolean; question: EduQuestion }>(
    `/api/edu/wrong-book/${encodeURIComponent(questionId)}/retry`,
    { body: { answer } },
  )
}

export function eduGetLesson(id: string) {
  return eduApi<EduLesson>(`/api/edu/lessons/${encodeURIComponent(id)}`)
}

export function eduAdvance(id: string, body: Record<string, unknown>) {
  return eduApi<EduLesson>(`/api/edu/lessons/${encodeURIComponent(id)}/advance`, { body })
}

export function eduEndLesson(id: string) {
  return eduApi<EduLesson>(`/api/edu/lessons/${encodeURIComponent(id)}/end`, { method: 'POST' })
}

export function eduAttachLive(id: string) {
  return eduApi<EduLesson>(`/api/edu/lessons/${encodeURIComponent(id)}/live`, { method: 'POST' })
}

export function eduLessonTicket(id: string) {
  return eduApi<{ ticket: string; expiresAt: string; wsPath: string }>(
    `/api/edu/lessons/${encodeURIComponent(id)}/signal-ticket`,
    { method: 'POST' },
  )
}

export function eduLessonHeartbeat(id: string, networkType: string) {
  return eduApi(`/api/edu/lessons/${encodeURIComponent(id)}/heartbeat`, {
    method: 'POST',
    body: { networkType },
  })
}

export function eduHangupLive(id: string, reason: string) {
  return eduApi(`/api/edu/lessons/${encodeURIComponent(id)}/hangup-live`, {
    method: 'POST',
    body: { reason },
  })
}

export type EduReport = {
  id: string
  seq?: number
  lessonId: string
  createdAt: number
  startedAt: number
  endedAt: number | null
  timeLabel: string
  subject: string
  grade: string
  edition: string
  studentLogin: string
  kpTitle: string
  durationMs: number
  durationLabel: string
  attempts: number
  correct: number
  status: string
  protected: boolean
  offTopic: boolean
  weakPoints: string
  summary: string
}

export function eduReports(q = '') {
  const query = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
  return eduApi<{ items: EduReport[]; next: string | null }>(`/api/edu/reports${query}`)
}

export function eduReport(id: string) {
  return eduApi<EduReport>(`/api/edu/reports/${encodeURIComponent(id)}`)
}

export type EduConsult = {
  consultId: string
  kind: string
  liveSessionId: string | null
  status: string
  failReason: string | null
  startedAt: number
  endedAt: number | null
  speak: string
  live?: import('../types').LiveSession
}

export function eduStartConsult() {
  return eduApi<EduConsult>('/api/edu/consult', { method: 'POST' })
}

export function eduGetConsult(id: string) {
  return eduApi<EduConsult>(`/api/edu/consult/${encodeURIComponent(id)}`)
}

export function eduConsultTicket(id: string) {
  return eduApi<{ ticket: string; expiresAt: string; wsPath: string }>(
    `/api/edu/consult/${encodeURIComponent(id)}/signal-ticket`,
    { method: 'POST' },
  )
}

export function eduConsultHeartbeat(id: string, networkType: string) {
  return eduApi(`/api/edu/consult/${encodeURIComponent(id)}/heartbeat`, {
    method: 'POST',
    body: { networkType },
  })
}

export function eduHangupConsult(id: string, reason: string) {
  return eduApi(`/api/edu/consult/${encodeURIComponent(id)}/hangup`, {
    method: 'POST',
    body: { reason },
  })
}
