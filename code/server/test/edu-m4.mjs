/**
 * M4 契约：结课出报告、字段、越权、忙线、咨询隔离。
 * 运行：node server/test/edu-m4.mjs（仓库 code/ 目录）
 */
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { completePlacement } from './edu-helpers.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function findTxCli() {
  let dir = __dirname
  for (let i = 0; i < 6; i += 1) {
    const candidate = path.join(dir, 'node_modules', 'tsx', 'dist', 'cli.mjs')
    if (fs.existsSync(candidate)) return candidate
    dir = path.dirname(dir)
  }
  throw new Error('未找到 tsx')
}

const TSX_CLI = findTxCli()
const SERVER_PORT = 9412
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function assert(name, condition, detail = '') {
  record(name, Boolean(condition), detail)
  if (!condition) process.exitCode = 1
}

function startServer() {
  const dataDir = path.join(__dirname, '../data/edu-m4-test')
  fs.rmSync(dataDir, { recursive: true, force: true })
  const child = spawn(process.execPath, [TSX_CLI, path.join(__dirname, '../src/index.ts')], {
    env: {
      ...process.env,
      PORT: String(SERVER_PORT),
      ACCESS_TOKEN: 'ops-token',
      DATA_DIR: dataDir,
      VIDU_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', data => process.stdout.write(`  [server] ${data}`))
  child.stderr.on('data', data => process.stdout.write(`  [server!] ${data}`))
  return child
}

async function waitForHealth() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://localhost:${SERVER_PORT}/api/health`)
      if (res.ok) return true
    } catch {
      // wait
    }
    await new Promise(r => setTimeout(r, 250))
  }
  return false
}

async function call(pathname, { method = 'GET', body, cookie } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (cookie) headers.Cookie = cookie
  const res = await fetch(`http://localhost:${SERVER_PORT}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  const setCookie = res.headers.get('set-cookie') || ''
  const sid = /edu_sid=([^;]+)/.exec(setCookie)?.[1]
  return { status: res.status, json, cookie: sid ? `edu_sid=${sid}` : cookie }
}

async function main() {
  const server = startServer()
  try {
    assert('健康检查', await waitForHealth())

    const parentA = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_m4a', password: 'secret12', agree: true },
    })
    const parentB = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_m4b', password: 'secret12', agree: true },
    })
    assert('两家长注册', parentA.status === 200 && parentB.status === 200)

    const empty = await call('/api/edu/reports', { cookie: parentA.cookie })
    assert('空列表', empty.status === 200 && Array.isArray(empty.json?.items) && empty.json.items.length === 0)

    await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: parentA.cookie,
      body: { login: 'kid_m4', password: 'secret12', grade: '7' },
    })
    const stu = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'kid_m4', password: 'secret12', role: 'student' },
    })

    const placed = await completePlacement(call, stu.cookie, '数学', '7')
    const lesson = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { pathItemId: placed.pathItemId, subject: '数学', grade: '7' },
    })
    const busy = await call('/api/edu/consult', { method: 'POST', cookie: parentA.cookie })
    assert(
      '孩子上课中咨询 409',
      busy.status === 409 && busy.json?.error?.code === 'ORCH_PARENT_CHILD_BUSY',
      JSON.stringify(busy.json),
    )

    const ended = await call(`/api/edu/lessons/${lesson.json.lessonId}/end`, {
      method: 'POST',
      cookie: stu.cookie,
    })
    assert('结课', ended.status === 200 && ended.json?.completion === 'unfinished')

    const list = await call('/api/edu/reports', { cookie: parentA.cookie })
    const item = list.json?.items?.[0]
    assert(
      '结课自动出报告',
      list.status === 200 && item?.seq === 1 && item?.subject === '数学' && item?.status === 'unfinished',
      JSON.stringify(list.json),
    )
    assert(
      '正确数不超过尝试',
      item && item.correct <= item.attempts && !String(item.summary || '').includes('掌握优秀'),
      JSON.stringify(item),
    )

    const detail = await call(`/api/edu/reports/${item.id}`, { cookie: parentA.cookie })
    assert(
      '详情字段',
      detail.status === 200 &&
        detail.json?.studentLogin === 'kid_m4' &&
        typeof detail.json?.weakPoints === 'string' &&
        typeof detail.json?.summary === 'string',
      JSON.stringify(detail.json),
    )

    const stolenStu = await call(`/api/edu/reports/${item.id}`, { cookie: stu.cookie })
    assert(
      '学生读报告 403',
      stolenStu.status === 403 && stolenStu.json?.error?.code === 'AUTHZ_DENIED',
      JSON.stringify(stolenStu.json),
    )
    const stolenPar = await call(`/api/edu/reports/${item.id}`, { cookie: parentB.cookie })
    assert('越权 404', stolenPar.status === 404, JSON.stringify(stolenPar.json))

    const scored = await call(`/api/edu/reports/${item.id}`, {
      method: 'PUT',
      cookie: parentA.cookie,
      body: { correct: 99 },
    })
    assert('无改分接口', scored.status === 404 || scored.json?.error, String(scored.status))

    const searched = await call('/api/edu/reports?q=数学', { cookie: parentA.cookie })
    assert('搜索命中', searched.json?.items?.length === 1, JSON.stringify(searched.json))
    const injected = await call('/api/edu/reports?q=%27%20OR%201=1', { cookie: parentA.cookie })
    assert('搜索不拼接', injected.status === 200 && Array.isArray(injected.json?.items), JSON.stringify(injected.json))

    const consult = await call('/api/edu/consult', { method: 'POST', cookie: parentA.cookie })
    assert(
      '无 Key 咨询失败码',
      consult.status === 503 && consult.json?.error?.code === 'DH_UPSTREAM_UNCONFIGURED' && consult.json?.error?.consultId,
      JSON.stringify(consult.json),
    )
    const consultId = consult.json?.error?.consultId
    assert(
      '咨询与课次不是同一 id',
      consultId && consultId !== lesson.json.lessonId,
      `${consultId} vs ${lesson.json.lessonId}`,
    )

    const source = fs.readFileSync(path.join(__dirname, '../../web/src/pages/edu/ParentHomePage.vue'), 'utf8')
    assert(
      '家长无开始上课主按钮',
      !source.includes('STU-START') && !source.includes('>开始上课<'),
      'ParentHome 含上课 CTA',
    )
    const rpt = fs.readFileSync(path.join(__dirname, '../../web/src/pages/edu/ParentReportPage.vue'), 'utf8')
    assert('详情无改分', !rpt.includes('RPT-FAKE') && !rpt.includes('v-model') && !rpt.includes('改分'), '报告详情含改分')
  } finally {
    server.kill()
  }

  const failed = results.filter(r => !r.ok).length
  console.log(`\nedu-m4 ${failed ? 'FAIL' : 'PASS'} ${results.length - failed}/${results.length}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
