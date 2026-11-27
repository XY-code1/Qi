import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const here = path.dirname(fileURLToPath(import.meta.url))
const dbFile = path.resolve(here, '../data/digital-human-live.db')
const outFile = path.resolve(here, '../data/teacher-qiming.jpg')
const db = new Database(dbFile)
const row = db
  .prepare(
    `SELECT avatar_uri FROM live_sessions
     WHERE avatar_uri LIKE 'data:image/jpeg%' OR avatar_uri LIKE 'data:image/png%'
     ORDER BY created_at DESC LIMIT 1`,
  )
  .get()
if (!row?.avatar_uri) throw new Error('no raster avatar in live_sessions')
const match = String(row.avatar_uri).match(/^data:image\/(jpeg|png);base64,(.+)$/)
if (!match) throw new Error('cannot parse data uri')
const buf = Buffer.from(match[2], 'base64')
fs.writeFileSync(outFile, buf)
db.prepare('UPDATE teacher_templates SET image_uri = ?').run(row.avatar_uri)
console.log('wrote', outFile, buf.length, 'templates', db.prepare('SELECT kind, length(image_uri) n FROM teacher_templates').all())
