import type { DB } from '../db'
import { EduError } from './errors'
import { applyGrade } from './mastery'
import { rebuildPath } from './path-engine'

/** 内容包常量：口令白名单。不可把「我会了」放进来。 */
export const PHRASE_WHITELIST = {
  reteach: ['没听懂', '再讲一遍', '重复'],
  drill: ['我做题', '开始做题', '出题'],
  pullback: ['回到刚才'],
} as const

const MASTERED_FORBIDDEN = ['我会了', '学会了', '掌握了', '我掌握了']

export type EvidenceWant = 'phase' | 'mastery' | 'path' | 'grade'

export type EvidencePack = {
  questionId?: string
  correct?: boolean
  kpId?: string
  phrase?: string
  asr?: { bargeIn?: boolean; silenceMs?: number }
  guess?: boolean
  lessonEnded?: boolean
}

export type PhraseKind = 'reteach' | 'drill' | 'pullback' | null

function normPhrase(raw: string) {
  return String(raw || '').trim().replace(/\s+/g, '')
}

export function matchPhrase(raw: string | undefined): PhraseKind {
  const text = normPhrase(raw || '')
  if (!text) return null
  for (const [kind, list] of Object.entries(PHRASE_WHITELIST) as [PhraseKind, readonly string[]][]) {
    if (!kind) continue
    if (list.some(item => text.includes(normPhrase(item)))) return kind
  }
  return null
}

function isMasteredBoast(raw: string | undefined) {
  const text = normPhrase(raw || '')
  return MASTERED_FORBIDDEN.some(item => text.includes(normPhrase(item)))
}

function hasAsrOnly(pack: EvidencePack) {
  const asr = pack.asr
  if (!asr) return false
  const signal = Boolean(asr.bargeIn) || (typeof asr.silenceMs === 'number' && asr.silenceMs > 0)
  const answers = Boolean(pack.questionId)
  const phrase = Boolean(normPhrase(pack.phrase || ''))
  return signal && !answers && !phrase && !pack.lessonEnded
}

function requireOwned(db: DB, lessonId: string, studentId: string) {
  const row = db
    .prepare('SELECT id, student_id AS studentId, status, path_item_id AS pathItemId FROM lessons WHERE id = ?')
    .get(lessonId) as { id: string; studentId: string; status: string; pathItemId: string | null } | undefined
  if (!row || row.studentId !== studentId) throw new EduError('AUTHZ_DENIED')
  return row
}

/**
 * 课中写 phase / mastery / path 的唯一入口。
 * 诊断 initFromDiagnostic 与诊断后 rebuild 不走本闸。
 */
export function commitEvidence(
  db: DB,
  studentId: string,
  input: { lessonId?: string | null; want: EvidenceWant; pack: EvidencePack },
) {
  const want = input.want === 'grade' ? 'mastery' : input.want
  const pack = input.pack || {}
  const lessonId = input.lessonId || null
  if (lessonId) requireOwned(db, lessonId, studentId)

  if (pack.guess === true) throw new EduError('EVID_GUESS_FORBIDDEN')
  if (isMasteredBoast(pack.phrase) && want === 'mastery') throw new EduError('EVID_GUESS_FORBIDDEN')
  if (hasAsrOnly(pack) && (want === 'mastery' || want === 'path')) throw new EduError('EVID_ASR_ALONE')

  if (want === 'mastery') {
    if (!pack.questionId) throw new EduError('EVID_INSUFFICIENT')
    const q = db
      .prepare('SELECT id, kp_id AS kpId FROM questions WHERE id = ?')
      .get(pack.questionId) as { id: string; kpId: string } | undefined
    if (!q) throw new EduError('EVID_INSUFFICIENT')
    const kpId = pack.kpId || q.kpId
    const correct = pack.correct === true
    const result = applyGrade(db, studentId, { kpId, questionId: pack.questionId, correct })
    return { ok: true, want, mastery: result }
  }

  if (want === 'phase') {
    const phraseKind = matchPhrase(pack.phrase)
    const hasAnswer = Boolean(pack.questionId)
    if (!phraseKind && !hasAnswer) {
      if (pack.asr) throw new EduError('EVID_ASR_ALONE')
      throw new EduError('EVID_INSUFFICIENT')
    }
    return { ok: true, want, phraseKind, allowed: phraseKind || 'answer' }
  }

  if (want === 'path') {
    if (!lessonId) throw new EduError('EVID_PATH_LOCKED')
    const row = requireOwned(db, lessonId, studentId)
    if (row.status === 'in_progress' || !pack.lessonEnded) throw new EduError('EVID_PATH_LOCKED')
    return { ok: true, want }
  }

  throw new EduError('EVID_INSUFFICIENT')
}

export function gradeViaGate(
  db: DB,
  studentId: string,
  lessonId: string,
  input: { kpId: string; questionId: string; correct: boolean },
) {
  return commitEvidence(db, studentId, {
    lessonId,
    want: 'mastery',
    pack: { kpId: input.kpId, questionId: input.questionId, correct: input.correct },
  })
}

export function assertPhaseAdvanceAllowed(
  db: DB,
  studentId: string,
  lessonId: string,
  pack: EvidencePack,
) {
  return commitEvidence(db, studentId, { lessonId, want: 'phase', pack })
}

export function rebuildPathAfterLessonEnd(
  db: DB,
  studentId: string,
  lessonId: string,
  subject: string,
  grade: string,
) {
  commitEvidence(db, studentId, {
    lessonId,
    want: 'path',
    pack: { lessonEnded: true },
  })
  rebuildPath(db, studentId, subject, grade)
}
