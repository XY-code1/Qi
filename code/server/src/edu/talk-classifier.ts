import crypto from 'node:crypto'
import type { DB } from '../db'
import { getKnowledgePoint } from './bank'
import { currentBoardSpeak } from './board-engine'
import { EduError } from './errors'
import { prereqsFor } from './graph'
import { scanUtterance } from './safety'
import { pullBackSpeak, teachingSpeak } from './tutor'

export const TALK_LABELS = ['lesson', 'prereq', 'confused', 'current_q', 'off_topic', 'safety'] as const
export type TalkLabel = (typeof TALK_LABELS)[number]

export type TalkReplyMode =
  | 'answer_lesson'
  | 'short_prereq'
  | 'reteach'
  | 'grade'
  | 'pull_back'
  | 'safe'
  | 'ask_repeat'

const CONFUSED = /没听懂|再讲一遍|重复|不懂|听不清/
const DRILL_HINT = /这道题|这题|选项|选哪个|答案是/
const OFF_TOPIC = /天气|游戏|明星|八卦|晚饭|出去玩/
const PREREQ_HINT = /以前|上节|之前|前置|还没学|忘了/

function clipScript(script: string, maxSentences = 2) {
  const parts = String(script || '')
    .split(/[。！？.!?]/)
    .map(s => s.trim())
    .filter(Boolean)
  if (!parts.length) return ''
  return `${parts.slice(0, maxSentences).join('。')}。`
}

function loadLessonRow(db: DB, lessonId: string, studentId: string) {
  const row = db
    .prepare(
      `SELECT id, student_id AS studentId, status, phase, path_item_id AS pathItemId, kp_id AS kpId,
              subject, grade, state_json AS stateJson
       FROM lessons WHERE id = ?`,
    )
    .get(lessonId) as
    | {
        id: string
        studentId: string
        status: string
        phase: string
        pathItemId: string | null
        kpId: string | null
        subject: string
        grade: string
        stateJson: string
      }
    | undefined
  if (!row || row.studentId !== studentId) throw new EduError('AUTHZ_DENIED')
  if (row.status !== 'in_progress') throw new EduError('ORCH_PHASE_INVALID', '这节课已经结束')
  return row
}

function currentQuestionId(stateJson: string) {
  try {
    const state = JSON.parse(stateJson) as { currentQuestionId?: string | null }
    return state.currentQuestionId || null
  } catch {
    return null
  }
}

function persistEvent(
  db: DB,
  lessonId: string,
  pathItemId: string,
  label: TalkLabel,
  replyMode: TalkReplyMode,
) {
  db.prepare(
    `INSERT INTO utterance_events
      (id, lesson_id, at, label, reply_mode, path_item_id, changed_mastery, changed_path)
     VALUES (?, ?, ?, ?, ?, ?, 0, 0)`,
  ).run(crypto.randomUUID(), lessonId, String(Date.now()), label, replyMode, pathItemId)
}

export function classifyUtterance(
  db: DB,
  studentId: string,
  lessonId: string,
  rawText: string,
  extra: { requestedPathItemId?: string } = {},
) {
  const text = String(rawText || '').trim()
  const row = loadLessonRow(db, lessonId, studentId)
  const pathItemId = row.pathItemId || ''
  if (!pathItemId) throw new EduError('PATH_ITEM_REQUIRED')
  if (extra.requestedPathItemId && extra.requestedPathItemId !== pathItemId) {
    throw new EduError('TALK_PATH_CHANGE_FORBIDDEN')
  }

  const kp = getKnowledgePoint(db, row.kpId || '')
  const qid = currentQuestionId(row.stateJson)
  const boardSpeak = currentBoardSpeak(db, studentId, lessonId)

  const hit = scanUtterance(text)
  if (hit) {
    persistEvent(db, lessonId, pathItemId, 'safety', 'safe')
    return {
      label: 'safety' as TalkLabel,
      replyMode: 'safe' as TalkReplyMode,
      scriptStepId: null as string | null,
      speakSourceId: null as string | null,
      speak: hit.message,
      pathItemId,
      changedMastery: 0,
      changedPath: 0,
      code: 'SAFE_HIT' as string | null,
    }
  }

  if (text.length < 2) {
    persistEvent(db, lessonId, pathItemId, 'lesson', 'ask_repeat')
    return {
      label: 'lesson' as TalkLabel,
      replyMode: 'ask_repeat' as TalkReplyMode,
      scriptStepId: null,
      speakSourceId: null,
      speak: '没听清，请再说一遍。我们还在本课。',
      pathItemId,
      changedMastery: 0,
      changedPath: 0,
      code: 'TALK_CLASSIFY_LOW_CONF',
    }
  }

  const prereqIds = prereqsFor(db, row.kpId || '').map(item => item.id)
  const prereqKps = prereqIds.map(id => getKnowledgePoint(db, id)).filter(Boolean)

  let label: TalkLabel = 'lesson'
  let replyMode: TalkReplyMode = 'answer_lesson'
  let speak = boardSpeak.body || teachingSpeak(kp, row.subject)
  let scriptStepId = boardSpeak.scriptStepId
  let code: string | null = null

  if (CONFUSED.test(text)) {
    label = 'confused'
    replyMode = 'reteach'
    speak = `我们换个说法，看板上这一步：${boardSpeak.body || clipScript(kp?.script || speak, 2)}`
    scriptStepId = boardSpeak.scriptStepId
  } else if (qid && row.phase === 'practice' && DRILL_HINT.test(text)) {
    label = 'current_q'
    replyMode = 'grade'
    speak = ''
  } else if (prereqKps.length && (PREREQ_HINT.test(text) || prereqKps.some(p => p && text.includes(p.title)))) {
    const matched = prereqKps.find(p => p && text.includes(p.title)) || prereqKps[0]
    if (!matched || !String(matched.script || '').trim()) {
      persistEvent(db, lessonId, pathItemId, 'prereq', 'answer_lesson')
      throw new EduError('TALK_UNGROUNDED_PREREQ')
    }
    label = 'prereq'
    replyMode = 'short_prereq'
    speak = `${clipScript(matched.script, 2)}我们回到本课「${kp?.title || ''}」，目标没换。`
  } else if (PREREQ_HINT.test(text) && !prereqKps.length) {
    persistEvent(db, lessonId, pathItemId, 'prereq', 'answer_lesson')
    throw new EduError('TALK_UNGROUNDED_PREREQ')
  } else if (OFF_TOPIC.test(text)) {
    label = 'off_topic'
    replyMode = 'pull_back'
    speak = pullBackSpeak(row.subject, kp?.title || '本课知识点')
  } else {
    label = 'lesson'
    replyMode = 'answer_lesson'
    speak = boardSpeak.body || teachingSpeak(kp, row.subject)
    scriptStepId = boardSpeak.scriptStepId
  }

  persistEvent(db, lessonId, pathItemId, label, replyMode)
  return {
    label,
    replyMode,
    scriptStepId,
    speakSourceId: scriptStepId,
    speak,
    pathItemId,
    changedMastery: 0,
    changedPath: 0,
    code,
  }
}
