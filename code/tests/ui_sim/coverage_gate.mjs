/**
 * 教育端 inventory 覆盖门禁。error 模式：未覆盖 interactive 或源码有未登记 ID → 失败。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const catalog = JSON.parse(fs.readFileSync(path.join(here, 'inventory-edu.json'), 'utf8'))
const webEdu = [
  path.resolve(here, '../../web/src/pages/edu'),
  path.resolve(here, '../../web/src/components/edu'),
]
const mode = process.argv.includes('--error') ? 'error' : 'warn'

function walk(dir, acc = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    if (fs.statSync(full).isDirectory()) walk(full, acc)
    else if (full.endsWith('.vue') || full.endsWith('.ts')) acc.push(full)
  }
  return acc
}

const found = new Set()
const blobs = []
for (const dir of webEdu) {
  for (const file of walk(dir)) {
    const text = fs.readFileSync(file, 'utf8')
    blobs.push(text)
    for (const match of text.matchAll(/data-testid="([A-Z][A-Z0-9-]+)"/g)) found.add(match[1])
  }
}
const blob = blobs.join('\n')
for (const item of catalog.items) {
  if (blob.includes(item.id)) found.add(item.id)
}

const byId = new Map(catalog.items.map(item => [item.id, item]))
const missingInCatalog = [...found].filter(id => !byId.has(id))
const extraInCatalog = catalog.items.filter(item => !found.has(item.id)).map(item => item.id)
const uncovered = catalog.items.filter(
  item => item.kind === 'interactive' && (!item.coveredBy || item.coveredBy.length === 0),
)

const problems = []
if (missingInCatalog.length) problems.push(`源码未入库: ${missingInCatalog.join(', ')}`)
if (extraInCatalog.length) problems.push(`库存无对应源码: ${extraInCatalog.join(', ')}`)
if (uncovered.length) problems.push(`interactive 无 coveredBy: ${uncovered.map(i => i.id).join(', ')}`)

const interactive = catalog.items.filter(i => i.kind === 'interactive').length
const covered = catalog.items.filter(i => i.kind === 'interactive' && i.coveredBy?.length).length
console.log(
  `coverage_gate ${mode}: found=${found.size} catalog=${catalog.items.length} interactive ${covered}/${interactive}`,
)
if (problems.length) {
  for (const line of problems) console.log(`  ${mode === 'error' ? 'FAIL' : 'WARN'} ${line}`)
  if (mode === 'error') process.exitCode = 1
} else {
  console.log('coverage_gate OK')
}
