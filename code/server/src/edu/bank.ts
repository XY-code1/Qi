import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DB } from '../db'

const here = path.dirname(fileURLToPath(import.meta.url))

type PackFile = {
  edition: string
  packs: Array<{
    subject: string
    grade: string
    kp: { id: string; title: string; script: string }
    questions: Array<{
      id: string
      stem: string
      choices: string[]
      answer: string
      explain: string
    }>
  }>
}

export function seedRenjiaoIfEmpty(db: DB) {
  const n = db.prepare('SELECT COUNT(*) AS c FROM questions').get() as { c: number }
  if (n.c > 0) return
  const file = path.join(here, 'seed/renjiao-yu-shu-ying.json')
  const pack = JSON.parse(fs.readFileSync(file, 'utf8')) as PackFile
  const insertKp = db.prepare(
    'INSERT INTO knowledge_points (id, subject, grade, edition, title, script) VALUES (?, ?, ?, ?, ?, ?)',
  )
  const insertQ = db.prepare(
    'INSERT INTO questions (id, kp_id, stem, choices_json, answer, explain, qtype) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
  const tx = db.transaction(() => {
    for (const item of pack.packs) {
      insertKp.run(item.kp.id, item.subject, item.grade, pack.edition, item.kp.title, item.kp.script)
      for (const q of item.questions) {
        insertQ.run(q.id, item.kp.id, q.stem, JSON.stringify(q.choices), q.answer, q.explain, 'choice')
      }
    }
  })
  tx()
}

export function listSubjects(db: DB) {
  const rows = db
    .prepare(
      `SELECT kp.subject AS subject,
              COUNT(q.id) AS questions,
              MIN(kp.title) AS title
       FROM knowledge_points kp
       LEFT JOIN questions q ON q.kp_id = kp.id
       GROUP BY kp.subject
       ORDER BY kp.subject`,
    )
    .all() as { subject: string; questions: number; title: string | null }[]
  const catalog = ['语文', '数学', '英语', '物理', '化学', '生物', '历史', '地理', '道德与法治']
  const byName = new Map(rows.map(r => [r.subject, r]))
  return catalog.map(subject => {
    const row = byName.get(subject)
    const questionCount = row?.questions || 0
    return {
      subject,
      ready: questionCount >= 3,
      questionCount,
      title: row?.title || '',
    }
  })
}

export type BankQuestion = {
  id: string
  stem: string
  choices_json: string
  answer: string
  explain: string
  qtype: string
  kp_id: string
  difficulty?: string
}

export type KnowledgePoint = {
  id: string
  subject: string
  grade: string
  edition: string
  title: string
  script: string
}

export function normalizeGrade(raw: string) {
  const t = String(raw || '').trim()
  if (t === '七年级' || t === '7') return '7'
  if (t === '八年级' || t === '8') return '8'
  if (t === '九年级' || t === '9') return '9'
  return t
}

export function subjectReady(db: DB, subject: string) {
  const row = db
    .prepare(
      `SELECT COUNT(q.id) AS c
       FROM knowledge_points kp
       LEFT JOIN questions q ON q.kp_id = kp.id
       WHERE kp.subject = ?`,
    )
    .get(subject) as { c: number }
  return (row?.c || 0) >= 3
}

export function getKnowledgePoint(db: DB, id: string): KnowledgePoint | null {
  return (
    (db
      .prepare(
        `SELECT id, subject, grade, edition, title, script FROM knowledge_points WHERE id = ?`,
      )
      .get(id) as KnowledgePoint | undefined) || null
  )
}

/** @deprecated 学生开课禁止 LIMIT 1；仅内部夹具。 */
export function pickKnowledge(db: DB, subject: string, grade: string): KnowledgePoint | null {
  const g = normalizeGrade(grade)
  const exact = db
    .prepare(
      `SELECT id, subject, grade, edition, title, script
       FROM knowledge_points WHERE subject = ? AND grade = ? LIMIT 1`,
    )
    .get(subject, g) as KnowledgePoint | undefined
  if (exact) return exact
  return (
    (db
      .prepare(
        `SELECT id, subject, grade, edition, title, script
         FROM knowledge_points WHERE subject = ? LIMIT 1`,
      )
      .get(subject) as KnowledgePoint | undefined) || null
  )
}

export function getQuestion(db: DB, id: string): BankQuestion | null {
  return (
    (db
      .prepare(
        `SELECT id, stem, choices_json, answer, explain, qtype, kp_id, difficulty FROM questions WHERE id = ?`,
      )
      .get(id) as BankQuestion | undefined) || null
  )
}

const DIFF_ORDER = ['basic', 'practice', 'challenge'] as const

export function drawByKp(
  db: DB,
  kpId: string,
  difficultyPref: string,
  excludeIds: string[] = [],
): BankQuestion | null {
  const rows = db
    .prepare(
      `SELECT id, stem, choices_json, answer, explain, qtype, kp_id, difficulty
       FROM questions WHERE kp_id = ? AND trim(answer) != ''`,
    )
    .all(kpId) as BankQuestion[]
  const pool = rows.filter(r => !excludeIds.includes(r.id))
  if (!pool.length) return null
  const pref = DIFF_ORDER.includes(difficultyPref as (typeof DIFF_ORDER)[number])
    ? difficultyPref
    : 'basic'
  const ranked = [...DIFF_ORDER]
  const start = ranked.indexOf(pref as (typeof DIFF_ORDER)[number])
  const order = start >= 0 ? [...ranked.slice(start), ...ranked.slice(0, start)] : [...ranked]
  for (const diff of order) {
    const hit = pool.filter(r => (r.difficulty || 'basic') === diff)
    if (hit.length) return hit[Math.floor(Math.random() * hit.length)]
  }
  return pool[Math.floor(Math.random() * pool.length)]
}

function loadPool(db: DB, subject: string, grade: string | null): BankQuestion[] {
  if (grade) {
    return db
      .prepare(
        `SELECT q.id, q.stem, q.choices_json, q.answer, q.explain, q.qtype, q.kp_id
         FROM questions q
         JOIN knowledge_points kp ON kp.id = q.kp_id
         WHERE kp.subject = ? AND kp.grade = ?
         LIMIT 50`,
      )
      .all(subject, grade) as BankQuestion[]
  }
  return db
    .prepare(
      `SELECT q.id, q.stem, q.choices_json, q.answer, q.explain, q.qtype, q.kp_id
       FROM questions q
       JOIN knowledge_points kp ON kp.id = q.kp_id
       WHERE kp.subject = ?
       LIMIT 50`,
    )
    .all(subject) as BankQuestion[]
}

export function drawQuestion(db: DB, subject: string, grade: string, excludeIds: string[] = []) {
  const g = normalizeGrade(grade)
  let rows = loadPool(db, subject, g)
  if (!rows.length) rows = loadPool(db, subject, null)
  const pool = rows.filter(r => !excludeIds.includes(r.id))
  if (!pool.length) return null
  return pool[Math.floor(Math.random() * pool.length)]
}

export function publicQuestion(q: BankQuestion) {
  let choices: string[] = []
  try {
    choices = JSON.parse(q.choices_json)
  } catch {
    choices = []
  }
  return { id: q.id, stem: q.stem, choices, qtype: q.qtype }
}
