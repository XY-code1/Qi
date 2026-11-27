import type { DB } from '../db'
import { currentBoardSpeak, getBoardForLesson } from './board-engine'
import { EduError } from './errors'

export const ROOM_POSES = ['face_student', 'turn_board', 'point_step', 'lookback'] as const
export type RoomPose = (typeof ROOM_POSES)[number]

function requireStudentLesson(db: DB, lessonId: string, studentId: string) {
  const row = db
    .prepare(
      `SELECT id, student_id AS studentId, kind, status FROM lessons WHERE id = ?`,
    )
    .get(lessonId) as { id: string; studentId: string; kind: string; status: string } | undefined
  if (!row || row.studentId !== studentId) throw new EduError('AUTHZ_DENIED')
  if (row.kind !== 'student_lesson') throw new EduError('ROOM_PARENT_FORBIDDEN')
  return row
}

function poseFromBoard(db: DB, studentId: string, lessonId: string): RoomPose {
  const board = getBoardForLesson(db, studentId, lessonId)
  if (board.empty) return 'face_student'
  const seq = board.steps.find(step => step.id === board.currentStepId)?.seq || 1
  if (board.revealed.length <= 1) return 'turn_board'
  if (seq >= 2) return 'point_step'
  return 'face_student'
}

export function ensureClassroomSession(db: DB, lessonId: string, fail = false) {
  const existing = db
    .prepare(
      `SELECT lesson_id AS lessonId, renderer, ready_at AS readyAt, fail_code AS failCode, pose
       FROM classroom_sessions WHERE lesson_id = ?`,
    )
    .get(lessonId) as
    | { lessonId: string; renderer: string; readyAt: string | null; failCode: string | null; pose: string | null }
    | undefined
  if (existing) return existing
  const readyAt = fail ? null : String(Date.now())
  const failCode = fail ? 'ROOM_UNAVAILABLE' : null
  db.prepare(
    `INSERT INTO classroom_sessions (lesson_id, renderer, ready_at, fail_code, pose)
     VALUES (?, 'self-scene', ?, ?, 'face_student')`,
  ).run(lessonId, readyAt, failCode)
  return {
    lessonId,
    renderer: 'self-scene',
    readyAt,
    failCode,
    pose: 'face_student',
  }
}

export function getClassroom(db: DB, studentId: string, lessonId: string, opts: { simFail?: boolean; lookback?: boolean } = {}) {
  requireStudentLesson(db, lessonId, studentId)
  const session = ensureClassroomSession(db, lessonId, Boolean(opts.simFail))
  if (opts.simFail) {
    db.prepare(
      `UPDATE classroom_sessions SET ready_at = NULL, fail_code = 'ROOM_UNAVAILABLE' WHERE lesson_id = ?`,
    ).run(lessonId)
  }
  const row = db
    .prepare(
      `SELECT renderer, ready_at AS readyAt, fail_code AS failCode, pose FROM classroom_sessions WHERE lesson_id = ?`,
    )
    .get(lessonId) as { renderer: string; readyAt: string | null; failCode: string | null; pose: string | null }

  const failed = Boolean(opts.simFail || row.failCode)
  if (failed) {
    return {
      ready: false,
      pose: 'face_student' as RoomPose,
      failCode: 'ROOM_UNAVAILABLE' as const,
      renderer: row.renderer,
      live: false,
    }
  }

  const pose: RoomPose = opts.lookback ? 'lookback' : poseFromBoard(db, studentId, lessonId)
  db.prepare('UPDATE classroom_sessions SET pose = ? WHERE lesson_id = ?').run(pose, lessonId)
  const speak = currentBoardSpeak(db, studentId, lessonId)
  return {
    ready: true,
    pose,
    failCode: null as string | null,
    renderer: row.renderer,
    live: false,
    scriptStepId: speak.scriptStepId,
  }
}

export function assertNotFakeReady(ready: boolean, failCode: string | null) {
  if (!ready && failCode === 'ROOM_UNAVAILABLE') return
  if (ready && failCode) throw new EduError('ROOM_FAKE_FORBIDDEN')
}
