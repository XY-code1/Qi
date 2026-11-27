import crypto from 'node:crypto'
import type { DB } from '../db'
import { normalizeGrade } from './bank'
import { EduError } from './errors'
import { getMastery, type MasteryState } from './mastery'

export const ENGINE_VERSION = 'w2.1'
const PER_DAY = 2

function ymd(offset = 0) {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() + offset)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function addDays(base: string, n: number) {
  const [y, m, d] = base.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  const yy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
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

function loadOrCreatePath(db: DB, studentId: string, subject: string, grade: string) {
  const existing = db
    .prepare('SELECT id FROM learning_paths WHERE student_id = ? AND subject = ? AND grade = ?')
    .get(studentId, subject, grade) as { id: string } | undefined
  if (existing) {
    db.prepare('UPDATE learning_paths SET engine_version = ?, updated_at = ? WHERE id = ?').run(
      ENGINE_VERSION,
      Date.now(),
      existing.id,
    )
    return existing.id
  }
  const id = crypto.randomUUID()
  db.prepare(
    `INSERT INTO learning_paths (id, student_id, subject, grade, engine_version, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, studentId, subject, grade, ENGINE_VERSION, Date.now())
  return id
}

function topoOrder(
  kps: { id: string; title: string }[],
  edges: { kp_id: string; requires_kp_id: string }[],
) {
  const ids = kps.map(k => k.id)
  const indeg = new Map(ids.map(id => [id, 0]))
  const down = new Map<string, string[]>()
  for (const e of edges) {
    if (!indeg.has(e.kp_id) || !indeg.has(e.requires_kp_id)) continue
    indeg.set(e.kp_id, (indeg.get(e.kp_id) || 0) + 1)
    const list = down.get(e.requires_kp_id) || []
    list.push(e.kp_id)
    down.set(e.requires_kp_id, list)
  }
  const queue = ids.filter(id => (indeg.get(id) || 0) === 0)
  const out: string[] = []
  while (queue.length) {
    const n = queue.shift()!
    out.push(n)
    for (const next of down.get(n) || []) {
      const d = (indeg.get(next) || 0) - 1
      indeg.set(next, d)
      if (d === 0) queue.push(next)
    }
  }
  if (out.length !== ids.length) throw new EduError('GRAPH_CYCLE')
  return out
}

export function rebuildPath(db: DB, studentId: string, subject: string, grade: string) {
  const g = normalizeGrade(grade)
  if (g !== '7') throw new EduError('DIAG_NO_PACK')
  if (!hasSubmittedDiag(db, studentId, subject, g)) throw new EduError('PATH_NO_DIAG')
  const kps = db
    .prepare(
      `SELECT kp.id, kp.title FROM knowledge_points kp
       JOIN knowledge_chapters ch ON ch.id = kp.chapter_id
       WHERE kp.subject = ? AND kp.grade = ?
       ORDER BY ch.seq ASC, kp.id ASC`,
    )
    .all(subject, g) as { id: string; title: string }[]
  if (!kps.length) throw new EduError('CURR_BELOW_FLOOR')
  const edges = db
    .prepare(
      `SELECT pr.kp_id, pr.requires_kp_id FROM knowledge_prereqs pr
       JOIN knowledge_points kp ON kp.id = pr.kp_id
       WHERE kp.subject = ? AND kp.grade = ?`,
    )
    .all(subject, g) as { kp_id: string; requires_kp_id: string }[]
  const order = topoOrder(kps, edges)
  const byId = new Map(kps.map(k => [k.id, k]))
  const needed: { id: string; title: string; state: MasteryState }[] = []
  for (const id of order) {
    const kp = byId.get(id)
    if (!kp) continue
    const m = getMastery(db, studentId, id)
    const state = (m?.state || 'unlearned') as MasteryState
    if (state === 'mastered') continue
    needed.push({ id, title: kp.title, state })
  }
  needed.sort((a, b) => {
    const ra = a.state === 'review' ? 0 : 1
    const rb = b.state === 'review' ? 0 : 1
    if (ra !== rb) return ra - rb
    return 0
  })
  const pathId = loadOrCreatePath(db, studentId, subject, g)
  const locked = db
    .prepare(
      `SELECT id, kp_id AS kpId, due_date AS dueDate, seq, status
       FROM path_items WHERE path_id = ? AND status = 'in_lesson'`,
    )
    .all(pathId) as { id: string; kpId: string; dueDate: string; seq: number; status: string }[]
  const lockedKps = new Set(locked.map(r => r.kpId))
  const doneRows = db
    .prepare(`SELECT id, kp_id AS kpId FROM path_items WHERE path_id = ? AND status = 'done'`)
    .all(pathId) as { id: string; kpId: string }[]
  const doneMastered = new Set<string>()
  for (const row of doneRows) {
    const m = getMastery(db, studentId, row.kpId)
    if (m?.state === 'mastered') doneMastered.add(row.kpId)
    else db.prepare('DELETE FROM path_items WHERE id = ?').run(row.id)
  }
  db.prepare(`DELETE FROM path_items WHERE path_id = ? AND status IN ('pending','blocked')`).run(pathId)
  const queue = needed.filter(k => !lockedKps.has(k.id) && !doneMastered.has(k.id))
  let seq = Math.max(0, ...locked.map(r => r.seq), 0)
  let day = 0
  let slot = locked.filter(r => r.dueDate === ymd(0)).length
  const ins = db.prepare(
    `INSERT INTO path_items (id, path_id, seq, kp_id, due_date, status, source) VALUES (?, ?, ?, ?, ?, 'pending', 'engine')`,
  )
  for (const kp of queue) {
    if (slot >= PER_DAY) {
      day += 1
      slot = 0
    }
    seq += 1
    ins.run(crypto.randomUUID(), pathId, seq, kp.id, addDays(ymd(0), day))
    slot += 1
  }
  return pathId
}

function enrichItems(
  db: DB,
  rows: { id: string; kpId: string; dueDate: string; status: string; seq: number; pathId: string }[],
) {
  return rows.map(row => {
    const kp = db
      .prepare('SELECT title, subject, grade FROM knowledge_points WHERE id = ?')
      .get(row.kpId) as { title: string; subject: string; grade: string } | undefined
    return {
      pathItemId: row.id,
      kpId: row.kpId,
      title: kp?.title || '',
      subject: kp?.subject || '',
      grade: kp?.grade || '',
      dueDate: row.dueDate,
      status: row.status,
      seq: row.seq,
    }
  })
}

export function todayPath(db: DB, studentId: string) {
  const today = ymd(0)
  const rows = db
    .prepare(
      `SELECT pi.id, pi.kp_id AS kpId, pi.due_date AS dueDate, pi.status, pi.seq, pi.path_id AS pathId
       FROM path_items pi
       JOIN learning_paths p ON p.id = pi.path_id
       WHERE p.student_id = ? AND pi.due_date <= ? AND pi.status IN ('pending','in_lesson')
       ORDER BY pi.due_date ASC, pi.seq ASC`,
    )
    .all(studentId, today) as { id: string; kpId: string; dueDate: string; status: string; seq: number; pathId: string }[]
  const any = db.prepare('SELECT id FROM learning_paths WHERE student_id = ? LIMIT 1').get(studentId)
  return { items: enrichItems(db, rows), date: today, needDiag: !any }
}

export function weekPath(db: DB, studentId: string) {
  const start = ymd(0)
  const end = addDays(start, 6)
  const rows = db
    .prepare(
      `SELECT pi.id, pi.kp_id AS kpId, pi.due_date AS dueDate, pi.status, pi.seq, pi.path_id AS pathId
       FROM path_items pi
       JOIN learning_paths p ON p.id = pi.path_id
       WHERE p.student_id = ? AND pi.due_date >= ? AND pi.due_date <= ?
       ORDER BY pi.due_date ASC, pi.seq ASC`,
    )
    .all(studentId, start, end) as { id: string; kpId: string; dueDate: string; status: string; seq: number; pathId: string }[]
  const items = enrichItems(db, rows)
  const days = []
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(start, i)
    days.push({
      date,
      today: i === 0,
      items: items.filter(it => it.dueDate === date),
    })
  }
  return { days, needDiag: items.length === 0 }
}

export function getPathItem(db: DB, pathItemId: string, studentId: string) {
  const row = db
    .prepare(
      `SELECT pi.id, pi.kp_id AS kpId, pi.due_date AS dueDate, pi.status, pi.seq, pi.path_id AS pathId,
              p.student_id AS studentId, p.subject, p.grade
       FROM path_items pi
       JOIN learning_paths p ON p.id = pi.path_id
       WHERE pi.id = ?`,
    )
    .get(pathItemId) as
    | {
        id: string
        kpId: string
        dueDate: string
        status: string
        seq: number
        pathId: string
        studentId: string
        subject: string
        grade: string
      }
    | undefined
  if (!row || row.studentId !== studentId) throw new EduError('AUTHZ_DENIED')
  return row
}

export function markPathItem(db: DB, pathItemId: string, status: 'in_lesson' | 'done' | 'pending') {
  db.prepare('UPDATE path_items SET status = ? WHERE id = ?').run(status, pathItemId)
}

export function lockPathItemKp(db: DB, pathItemId: string) {
  const row = db
    .prepare('SELECT kp_id AS kpId, status FROM path_items WHERE id = ?')
    .get(pathItemId) as { kpId: string; status: string } | undefined
  return row
}
