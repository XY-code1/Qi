import type { DB } from '../db'
import { EduError } from './errors'
import { normalizeGrade } from './bank'
import { seedBoardScripts } from './board-engine'
import { grade7Subjects } from './seed/grade7'
import { requireKpReady } from './graph'

const FLOORS: Record<string, { chapters: number; kps: number; items: number }> = {
  数学: { chapters: 8, kps: 24, items: 3 },
  语文: { chapters: 6, kps: 18, items: 3 },
  英语: { chapters: 8, kps: 20, items: 3 },
}

export function detectCycle(edges: Array<{ kp_id: string; requires_kp_id: string }>) {
  const graph = new Map<string, string[]>()
  for (const e of edges) {
    const list = graph.get(e.kp_id) || []
    list.push(e.requires_kp_id)
    graph.set(e.kp_id, list)
  }
  const state = new Map<string, number>()
  const walk = (node: string): boolean => {
    const st = state.get(node) || 0
    if (st === 1) return true
    if (st === 2) return false
    state.set(node, 1)
    for (const next of graph.get(node) || []) {
      if (walk(next)) return true
    }
    state.set(node, 2)
    return false
  }
  for (const node of graph.keys()) {
    if (walk(node)) return true
  }
  return false
}

export function ensureGrade7Pack(db: DB) {
  const subjects = grade7Subjects()
  const edges: Array<{ kp_id: string; requires_kp_id: string }> = []
  const tx = db.transaction(() => {
    for (const subj of subjects) {
      subj.chapters.forEach((chapter, seq) => {
        db.prepare(
          `INSERT INTO knowledge_chapters (id, subject, grade, seq, title)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET title=excluded.title, seq=excluded.seq, subject=excluded.subject, grade=excluded.grade`,
        ).run(chapter.id, subj.subject, subj.grade, seq + 1, chapter.title)
        for (const point of chapter.kps) {
          if (point.prereq) edges.push({ kp_id: point.id, requires_kp_id: point.prereq })
          db.prepare(
            `INSERT INTO knowledge_points (id, subject, grade, edition, title, script, chapter_id, curriculum_tag)
             VALUES (?, ?, ?, '人教', ?, ?, ?, '课标')
             ON CONFLICT(id) DO UPDATE SET
               title=excluded.title, script=excluded.script, chapter_id=excluded.chapter_id,
               subject=excluded.subject, grade=excluded.grade, edition=excluded.edition`,
          ).run(point.id, subj.subject, subj.grade, point.title, point.script, chapter.id)
          for (const item of point.questions) {
            if (!String(item.answer || '').trim()) throw new EduError('CURR_LLM_FILL_FORBIDDEN')
            db.prepare(
              `INSERT INTO questions (id, kp_id, stem, choices_json, answer, explain, qtype, difficulty)
               VALUES (?, ?, ?, ?, ?, ?, 'choice', ?)
               ON CONFLICT(id) DO UPDATE SET
                 stem=excluded.stem, choices_json=excluded.choices_json, answer=excluded.answer,
                 explain=excluded.explain, difficulty=excluded.difficulty, kp_id=excluded.kp_id`,
            ).run(
              item.id,
              point.id,
              item.stem,
              JSON.stringify(item.choices),
              item.answer,
              item.explain,
              item.difficulty,
            )
          }
        }
      })
    }
    if (detectCycle(edges)) throw new EduError('GRAPH_CYCLE')
    for (const subj of subjects) {
      for (const chapter of subj.chapters) {
        for (const point of chapter.kps) requireKpReady(db, point.id)
      }
    }
    db.prepare('DELETE FROM knowledge_prereqs').run()
    const ins = db.prepare('INSERT INTO knowledge_prereqs (kp_id, requires_kp_id) VALUES (?, ?)')
    for (const e of edges) ins.run(e.kp_id, e.requires_kp_id)
  })
  tx()
  seedBoardScripts(db)
}

export function subjectFloor(db: DB, subject: string, grade: string) {
  const g = normalizeGrade(grade)
  const need = FLOORS[subject]
  if (!need || g !== '7') {
    const kps = db
      .prepare('SELECT COUNT(*) AS c FROM knowledge_points WHERE subject = ? AND grade = ?')
      .get(subject, g) as { c: number }
    return { ok: kps.c > 0, chapters: 0, kps: kps.c, minItems: 0, need }
  }
  const chapters = db
    .prepare('SELECT COUNT(*) AS c FROM knowledge_chapters WHERE subject = ? AND grade = ?')
    .get(subject, g) as { c: number }
  const kps = db
    .prepare('SELECT id FROM knowledge_points WHERE subject = ? AND grade = ?')
    .all(subject, g) as { id: string }[]
  let minItems = kps.length ? Number.POSITIVE_INFINITY : 0
  for (const row of kps) {
    const n = db.prepare('SELECT COUNT(*) AS c FROM questions WHERE kp_id = ? AND trim(answer) != \'\'').get(row.id) as {
      c: number
    }
    const script = db.prepare('SELECT script FROM knowledge_points WHERE id = ?').get(row.id) as { script: string }
    if (!String(script?.script || '').trim()) minItems = 0
    minItems = Math.min(minItems, n.c)
  }
  const ok = chapters.c >= need.chapters && kps.length >= need.kps && minItems >= need.items
  return { ok, chapters: chapters.c, kps: kps.length, minItems: Number.isFinite(minItems) ? minItems : 0, need }
}

export function assertGrade7Floors(db: DB, subject: string, grade: string) {
  const g = normalizeGrade(grade)
  if (g !== '7') throw new EduError('DIAG_NO_PACK')
  const floor = subjectFloor(db, subject, g)
  if (!floor.ok) throw new EduError('CURR_BELOW_FLOOR')
  return floor
}
