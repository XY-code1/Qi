import crypto from 'node:crypto'
import type { DB } from '../db'
import { EduError } from './errors'

const REQUIRED = ['学科', '年级', '知识点', '题干', '答案', '解析']

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i += 1
        } else inQuotes = false
      } else cell += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === ',') {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1
      row.push(cell.trim())
      cell = ''
      if (row.some(c => c)) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell.trim())
  if (row.some(c => c)) rows.push(row)
  return rows
}

function normalizeGrade(raw: string) {
  const t = raw.trim()
  if (t === '七年级' || t === '7') return '7'
  if (t === '八年级' || t === '8') return '8'
  if (t === '九年级' || t === '9') return '9'
  return t
}

export function importCsv(db: DB, text: string) {
  const rows = parseCsv(text)
  if (!rows.length) throw new EduError('TUTOR_NO_PACK', '文件为空', 422)
  const header = rows[0]
  const missing = REQUIRED.filter(col => !header.includes(col))
  if (missing.length) {
    throw new EduError('TUTOR_NO_PACK', `缺必填列：${missing.join('、')}，已全部拒绝`, 422)
  }
  const idx = Object.fromEntries(REQUIRED.map(col => [col, header.indexOf(col)]))
  const insertKp = db.prepare(
    'INSERT INTO knowledge_points (id, subject, grade, edition, title, script) VALUES (?, ?, ?, ?, ?, ?)',
  )
  const findKp = db.prepare(
    'SELECT id FROM knowledge_points WHERE subject = ? AND grade = ? AND title = ?',
  )
  const insertQ = db.prepare(
    'INSERT INTO questions (id, kp_id, stem, choices_json, answer, explain, qtype) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
  let n = 0
  const tx = db.transaction(() => {
    for (const line of rows.slice(1)) {
      const subject = line[idx['学科']]
      const grade = normalizeGrade(line[idx['年级']] || '')
      const title = line[idx['知识点']]
      const stem = line[idx['题干']]
      const answer = line[idx['答案']]
      const explain = line[idx['解析']] || ''
      if (!subject || !grade || !title || !stem || !answer) {
        throw new EduError('TUTOR_NO_PACK', '存在空必填单元格，已全部拒绝', 422)
      }
      let kp = findKp.get(subject, grade, title) as { id: string } | undefined
      if (!kp) {
        const id = `kp-imp-${crypto.randomUUID()}`
        insertKp.run(id, subject, grade, '导入', title, title)
        kp = { id }
      }
      insertQ.run(`q-imp-${crypto.randomUUID()}`, kp.id, stem, '[]', answer, explain, 'short')
      n += 1
    }
  })
  tx()
  return { n }
}
