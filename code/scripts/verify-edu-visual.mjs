/**
 * 教育端视觉证据：检查 evidence/edu 下 plan 列出的 PNG。
 * 缺文件 → 视觉 FAIL（T17 机读门禁）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const dir = path.resolve(here, '../../all_docs/qa/evidence/edu')
const required = [
  'm1-login.png',
  'm1-register.png',
  'm1-bind.png',
  'm3-stu-home.png',
  'm3-stu-home-empty.png',
  'm3-class.png',
  'm3-class-drill.png',
  'm3-class-fail.png',
  'm3-class-safe.png',
  'm4-par-home.png',
  'm4-par-empty.png',
  'm4-par-report.png',
  'm4-par-ask.png',
  'm4-par-busy.png',
  'w2-today-need-diag.png',
  'w2-today.png',
  'w2-week.png',
  'w2-wrong.png',
  'w2-diag-empty.png',
  'w2-parent-path.png',
  'w3-spike.png',
  'w3-class.png',
  'w3-lookback.png',
  'w3-talk.png',
  'w3-drill.png',
  'w3-empty.png',
  'w3-fail.png',
]

if (!fs.existsSync(dir)) {
  console.log('verify-edu-visual FAIL: evidence/edu 不存在')
  process.exit(1)
}

const missing = required.filter(name => !fs.existsSync(path.join(dir, name)))
if (missing.length) {
  console.log(`verify-edu-visual FAIL: 缺 ${missing.join(', ')}`)
  process.exit(1)
}
console.log('verify-edu-visual OK:', required.join(', '))
