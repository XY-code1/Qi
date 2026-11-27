/**
 * 冻结集 ⊆ 对账表；--go 时冻结行不得为未开始/PARTIAL（Blocked/DEFER 除外）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const freezePath = path.join(root, 'all_docs/qa/本期必有CAP冻结.md')
const reconPath = path.join(root, 'all_docs/qa/CAP-CASE对账表.md')
const go = process.argv.includes('--go')

function parseCapTable(md) {
  const rows = []
  let headers = null
  for (const line of md.split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) {
      headers = null
      continue
    }
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim())
    if (cells[0] === 'CAP-ID') {
      headers = cells
      continue
    }
    if (!headers) continue
    if (/^-{3,}/.test(cells[0].replace(/:/g, ''))) continue
    if (!cells[0] || cells[0] === 'CAP-ID') continue
    const rec = {}
    headers.forEach((h, i) => {
      rec[h] = cells[i] || ''
    })
    rows.push(rec)
  }
  return rows
}

/** 展开 F-001–F-010 / CAP-ROLE-01–06 / 用 / 拼接的多段 */
function expandCapCell(cell) {
  const ids = new Set()
  const parts = cell.split('/').map(p => p.trim()).filter(Boolean)
  for (const part of parts) {
    const f = part.match(/^F-(\d+)[–-]F-(\d+)$/)
    if (f) {
      const a = Number(f[1])
      const b = Number(f[2])
      for (let n = a; n <= b; n += 1) ids.add(`F-${String(n).padStart(3, '0')}`)
      continue
    }
    const oneF = part.match(/^F-(\d+)$/)
    if (oneF) {
      ids.add(`F-${String(Number(oneF[1])).padStart(3, '0')}`)
      continue
    }
    const cap = part.match(/^(CAP-[A-Z]+)-(\d+)[–-](\d+)$/)
    if (cap) {
      const a = Number(cap[2])
      const b = Number(cap[3])
      for (let n = a; n <= b; n += 1) ids.add(`${cap[1]}-${String(n).padStart(2, '0')}`)
      continue
    }
    const oneCap = part.match(/^(CAP-[A-Z]+)-(\d+)$/)
    if (oneCap) {
      ids.add(`${oneCap[1]}-${String(Number(oneCap[2])).padStart(2, '0')}`)
      continue
    }
    ids.add(part)
  }
  return ids
}

function fail(message) {
  console.error(`verify:cap FAIL: ${message}`)
  process.exitCode = 1
}

const freezeMd = fs.readFileSync(freezePath, 'utf8')
const reconMd = fs.readFileSync(reconPath, 'utf8')
if (!freezeMd.includes('cap-freeze:v1')) fail('冻结文件缺少 cap-freeze:v1')
if (!reconMd.includes('cap-reconcile:v1')) fail('对账表缺少 cap-reconcile:v1')

const freezeRows = parseCapTable(freezeMd)
const reconRows = parseCapTable(reconMd)
if (!freezeRows.length) fail('冻结表无数据行')
if (!reconRows.length) fail('对账表无数据行')

const have = new Set()
for (const row of reconRows) {
  for (const id of expandCapCell(row['CAP-ID'])) have.add(id)
}

for (const row of freezeRows) {
  const needed = expandCapCell(row['CAP-ID'])
  const missing = [...needed].filter(id => !have.has(id))
  if (missing.length) fail(`对账表未覆盖冻结 ${row['CAP-ID']}：缺 ${missing.slice(0, 8).join(', ')}`)
}

if (go && process.exitCode !== 1) {
  for (const row of freezeRows) {
    const rec = reconRows.find(r => r['CAP-ID'] === row['CAP-ID'])
      || reconRows.find(r => {
        const a = expandCapCell(r['CAP-ID'])
        const b = expandCapCell(row['CAP-ID'])
        return [...b].every(id => a.has(id))
      })
    const status = rec?.['状态'] || ''
    const allowBlocked = /Blocked/i.test(status) || /DEFER/.test(status)
    if (allowBlocked) continue
    if (/未开始|PARTIAL|未验/.test(status)) {
      fail(`go：${row['CAP-ID']} 状态=${status}`)
    }
  }
}

if (process.exitCode !== 1) {
  console.log(`verify:cap ${go ? 'GO' : 'OK'}: freeze=${freezeRows.length} reconcile=${reconRows.length}`)
}
