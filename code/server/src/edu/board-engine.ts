import type { DB } from '../db'
import { EduError } from './errors'

type StepRow = { id: string; seq: number; body: string }

function splitScript(script: string) {
  const parts = String(script || '')
    .split(/[。；;]/)
    .map(s => s.trim())
    .filter(Boolean)
  return parts.length ? parts : String(script || '').trim() ? [String(script).trim()] : []
}

export function seedBoardScripts(db: DB) {
  const kps = db
    .prepare(
      `SELECT id, script FROM knowledge_points WHERE grade = '7' AND trim(script) != ''`,
    )
    .all() as { id: string; script: string }[]
  const insScript = db.prepare(
    `INSERT INTO board_scripts (id, kp_id, step_count) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET step_count=excluded.step_count, kp_id=excluded.kp_id`,
  )
  const delSteps = db.prepare('DELETE FROM board_script_steps WHERE script_id = ?')
  const insStep = db.prepare(
    'INSERT INTO board_script_steps (script_id, id, seq, body) VALUES (?, ?, ?, ?)',
  )
  const tx = db.transaction(() => {
    for (const kp of kps) {
      const bodies = splitScript(kp.script)
      if (!bodies.length) continue
      const scriptId = `board-${kp.id}`
      insScript.run(scriptId, kp.id, bodies.length)
      delSteps.run(scriptId)
      bodies.forEach((body, idx) => {
        insStep.run(scriptId, `${scriptId}-s${idx + 1}`, idx + 1, body)
      })
    }
  })
  tx()
}

function requireLesson(db: DB, lessonId: string, studentId: string) {
  const row = db
    .prepare(
      `SELECT id, student_id AS studentId, kp_id AS kpId, status FROM lessons WHERE id = ?`,
    )
    .get(lessonId) as { id: string; studentId: string; kpId: string | null; status: string } | undefined
  if (!row || row.studentId !== studentId) throw new EduError('AUTHZ_DENIED')
  return row
}

function stepsOf(db: DB, scriptId: string): StepRow[] {
  return db
    .prepare('SELECT id, seq, body FROM board_script_steps WHERE script_id = ? ORDER BY seq ASC')
    .all(scriptId) as StepRow[]
}

function ensureState(db: DB, lessonId: string, scriptId: string | null, steps: StepRow[]) {
  const existing = db
    .prepare(
      `SELECT script_id AS scriptId, current_step_id AS currentStepId, revealed_json AS revealedJson
       FROM lesson_board_state WHERE lesson_id = ?`,
    )
    .get(lessonId) as { scriptId: string | null; currentStepId: string | null; revealedJson: string } | undefined
  if (existing) return existing
  const first = steps[0] || null
  const revealed = first ? [first.id] : []
  db.prepare(
    `INSERT INTO lesson_board_state (lesson_id, script_id, current_step_id, revealed_json)
     VALUES (?, ?, ?, ?)`,
  ).run(lessonId, scriptId, first?.id || null, JSON.stringify(revealed))
  return { scriptId, currentStepId: first?.id || null, revealedJson: JSON.stringify(revealed) }
}

export function getBoardForLesson(db: DB, studentId: string, lessonId: string, opts: { overlay?: boolean } = {}) {
  if (opts.overlay) throw new EduError('BOARD_OVERLAY_FORBIDDEN')
  const lesson = requireLesson(db, lessonId, studentId)
  const script = lesson.kpId
    ? (db.prepare('SELECT id FROM board_scripts WHERE kp_id = ?').get(lesson.kpId) as { id: string } | undefined)
    : undefined
  if (!script) {
    return {
      steps: [] as StepRow[],
      currentStepId: null as string | null,
      revealed: [] as string[],
      empty: true,
      code: 'BOARD_NO_SCRIPT' as const,
    }
  }
  const steps = stepsOf(db, script.id)
  const state = ensureState(db, lessonId, script.id, steps)
  let revealed: string[] = []
  try {
    revealed = JSON.parse(state.revealedJson)
  } catch {
    revealed = []
  }
  const current = steps.find(step => step.id === state.currentStepId) || null
  return {
    steps,
    currentStepId: state.currentStepId,
    revealed,
    currentBody: current?.body || null,
    empty: false,
    code: null as string | null,
  }
}

export function advanceBoardStep(db: DB, studentId: string, lessonId: string) {
  const board = getBoardForLesson(db, studentId, lessonId)
  if (board.empty || !board.steps.length) {
    return board
  }
  const idx = board.steps.findIndex(step => step.id === board.currentStepId)
  const next = board.steps[idx + 1]
  if (!next) return board
  const revealed = Array.from(new Set([...board.revealed, next.id]))
  db.prepare(
    `UPDATE lesson_board_state SET current_step_id = ?, revealed_json = ? WHERE lesson_id = ?`,
  ).run(next.id, JSON.stringify(revealed), lessonId)
  return getBoardForLesson(db, studentId, lessonId)
}

export function currentBoardSpeak(db: DB, studentId: string, lessonId: string) {
  const board = getBoardForLesson(db, studentId, lessonId)
  if (board.empty || !board.currentStepId) {
    return { scriptStepId: null as string | null, body: null as string | null, empty: true }
  }
  return { scriptStepId: board.currentStepId, body: board.currentBody, empty: false }
}
