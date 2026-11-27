import type { DB } from '../db'
import { EduError } from './errors'
import { normalizeGrade } from './bank'

export function getGraph(db: DB, subject: string, grade: string) {
  const g = normalizeGrade(grade)
  const chapters = db
    .prepare(
      `SELECT id, title, seq FROM knowledge_chapters WHERE subject = ? AND grade = ? ORDER BY seq ASC`,
    )
    .all(subject, g) as { id: string; title: string; seq: number }[]
  if (!chapters.length) {
    return { subject, grade: g, chapters: [] }
  }
  const kps = db
    .prepare(
      `SELECT id, title, chapter_id AS chapterId, script FROM knowledge_points WHERE subject = ? AND grade = ?`,
    )
    .all(subject, g) as { id: string; title: string; chapterId: string; script: string }[]
  const byChapter = new Map<string, typeof kps>()
  for (const kp of kps) {
    const list = byChapter.get(kp.chapterId) || []
    list.push(kp)
    byChapter.set(kp.chapterId, list)
  }
  return {
    subject,
    grade: g,
    chapters: chapters.map(ch => ({
      id: ch.id,
      title: ch.title,
      kps: (byChapter.get(ch.id) || []).map(kp => ({ id: kp.id, title: kp.title })),
    })),
  }
}

export function prereqsFor(db: DB, kpId: string) {
  return db
    .prepare('SELECT requires_kp_id AS id FROM knowledge_prereqs WHERE kp_id = ?')
    .all(kpId) as { id: string }[]
}

export function requireKpReady(db: DB, kpId: string) {
  const kp = db
    .prepare('SELECT id, script FROM knowledge_points WHERE id = ?')
    .get(kpId) as { id: string; script: string } | undefined
  if (!kp) throw new EduError('GRAPH_NOT_FOUND')
  if (!String(kp.script || '').trim()) throw new EduError('GRAPH_KP_NO_SCRIPT')
  const n = db.prepare('SELECT COUNT(*) AS c FROM questions WHERE kp_id = ? AND trim(answer) != \'\'').get(kpId) as {
    c: number
  }
  if (n.c < 1) throw new EduError('GRAPH_KP_NO_ITEM')
  return kp
}
