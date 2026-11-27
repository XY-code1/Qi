/**
 * T16 负向契约：IDOR / 角色越权 / 并发开课 / 注入 / LIMIT / 巨包 / 禁轮询信令 / uploads 无真名。
 * 运行：node server/test/edu-contract.mjs（仓库 code/ 目录）
 */
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { completePlacement } from './edu-helpers.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SRC_EDU = path.join(__dirname, '../src/edu')
const WEB_EDU = path.join(__dirname, '../../web/src/pages/edu')
const WEB_SRC = path.join(__dirname, '../../web/src')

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
const SERVER_PORT = 9413
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function assert(name, condition, detail = '') {
  record(name, Boolean(condition), detail)
  if (!condition) process.exitCode = 1
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const st = fs.statSync(full)
    if (st.isDirectory()) walk(full, acc)
    else acc.push(full)
  }
  return acc
}

function startServer() {
  const dataDir = path.join(__dirname, '../data/edu-contract-test')
  fs.rmSync(dataDir, { recursive: true, force: true })
  const child = spawn(process.execPath, [TSX_CLI, path.join(__dirname, '../src/index.ts')], {
    env: {
      ...process.env,
      PORT: String(SERVER_PORT),
      ACCESS_TOKEN: 'ops-token',
      DATA_DIR: dataDir,
      VIDU_API_KEY: '',
      PUBLIC_BASE_URL: `http://127.0.0.1:${SERVER_PORT}`,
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
      const res = await fetch(`http://127.0.0.1:${SERVER_PORT}/api/health`)
      if (res.ok) return true
    } catch {
      // wait
    }
    await new Promise(r => setTimeout(r, 250))
  }
  return false
}

async function call(pathname, { method = 'GET', body, cookie, headers = {}, raw } = {}) {
  const nextHeaders = { Accept: 'application/json', ...headers }
  let payload
  if (raw !== undefined) {
    payload = raw
  } else if (body !== undefined) {
    nextHeaders['Content-Type'] = nextHeaders['Content-Type'] || 'application/json'
    payload = JSON.stringify(body)
  }
  if (cookie) nextHeaders.Cookie = cookie
  const res = await fetch(`http://127.0.0.1:${SERVER_PORT}${pathname}`, {
    method,
    headers: nextHeaders,
    body: payload,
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
  return { status: res.status, json, text, cookie: sid ? `edu_sid=${sid}` : cookie }
}

function staticSqlConcat() {
  const hits = []
  for (const file of walk(SRC_EDU).filter(f => f.endsWith('.ts'))) {
    const rel = path.relative(SRC_EDU, file)
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/)
    lines.forEach((line, i) => {
      const trimmed = line.trim()
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return
      if (/\.(prepare|exec)\([^)]*\+/.test(line)) hits.push(`${rel}:${i + 1}`)
      if (
        /\b(SELECT|INSERT|UPDATE|DELETE)\b[\s\S]{0,80}\$\{(?!where\b)/i.test(line) &&
        !line.includes('${where}')
      ) {
        hits.push(`${rel}:${i + 1}`)
      }
    })
  }
  return hits
}

function staticNoSignalPoll() {
  const hits = []
  for (const file of [...walk(WEB_EDU), ...walk(path.join(WEB_SRC, 'api'))].filter(f =>
    /\.(ts|vue)$/.test(f),
  )) {
    const rel = path.relative(WEB_SRC, file)
    const text = fs.readFileSync(file, 'utf8')
    if (/setInterval\([^)]*\/signal/.test(text) || /setInterval[\s\S]{0,180}fetch\([^)]*\/signal/.test(text)) {
      hits.push(rel)
    }
    if (/method:\s*['"]GET['"][\s\S]{0,80}\/signal/.test(text)) hits.push(rel)
  }
  return hits
}

function staticUploadsNoName() {
  const routes = fs.readFileSync(path.join(__dirname, '../src/routes.ts'), 'utf8')
  const uuid = routes.includes('randomUUID()') && /\/uploads\/\$\{name\}/.test(routes)
  const pii = /uploads\/\$\{[^}]*(login|studentLogin|realName|displayName)/i.test(routes)
  return { uuid, pii }
}

function staticListLimits() {
  const report = fs.readFileSync(path.join(SRC_EDU, 'report.ts'), 'utf8')
  const orch = fs.readFileSync(path.join(SRC_EDU, 'orchestrator.ts'), 'utf8')
  return {
    reports: /ORDER BY created_at DESC, id DESC LIMIT \?/.test(report) && /LIST_LIMIT = 50/.test(report),
    events: /FROM lesson_events WHERE lesson_id = \? ORDER BY at ASC LIMIT \?/.test(orch),
  }
}

async function main() {
  const sqlHits = staticSqlConcat()
  assert('静态：edu 无 + 拼 SQL', sqlHits.length === 0, sqlHits.join('; '))
  const pollHits = staticNoSignalPoll()
  assert('静态：教育页无 HTTP 轮询 /signal', pollHits.length === 0, pollHits.join('; '))
  const up = staticUploadsNoName()
  assert('静态：uploads 用 uuid', up.uuid && !up.pii)
  const limits = staticListLimits()
  assert('静态：报告/事件列表有 LIMIT', limits.reports && limits.events, JSON.stringify(limits))
  const webAll = walk(WEB_SRC)
    .filter(f => /\.(ts|vue)$/.test(f))
    .map(f => fs.readFileSync(f, 'utf8'))
    .join('\n')
  assert(
    '静态：浏览器不发送 VIDU_API_KEY',
    !/VITE_VIDU/.test(webAll) && !/VIDU_API_KEY\s*[:=]/.test(webAll) && !/headers[\s\S]{0,80}VIDU_API_KEY/.test(webAll),
  )
  const lessonRoutes = fs.readFileSync(path.join(SRC_EDU, 'routes-lessons.ts'), 'utf8')
  const parentRoutes = fs.readFileSync(path.join(SRC_EDU, 'routes-parent.ts'), 'utf8')
  assert(
    '静态：教育 ticket/heartbeat 必须 await',
    /await lessonSignalTicket/.test(lessonRoutes) &&
      /await lessonHeartbeat/.test(lessonRoutes) &&
      /await lessonSignalTicket/.test(parentRoutes) &&
      /await lessonHeartbeat/.test(parentRoutes),
  )

  const server = startServer()
  try {
    assert('健康检查', await waitForHealth())

    const parentA = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_ct_a', password: 'secret12', agree: true },
    })
    const parentB = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_ct_b', password: 'secret12', agree: true },
    })
    const createdA = await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: parentA.cookie,
      body: { login: 'kid_ct_a', password: 'secret12', grade: '7' },
    })
    const createdB = await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: parentB.cookie,
      body: { login: 'kid_ct_b', password: 'secret12', grade: '7' },
    })
    const stuA = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'kid_ct_a', password: 'secret12', role: 'student' },
    })
    const stuB = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'kid_ct_b', password: 'secret12', role: 'student' },
    })
    assert(
      '两家账号就绪',
      parentA.status === 200 &&
        parentB.status === 200 &&
        createdA.json?.studentId &&
        createdB.json?.studentId &&
        stuA.status === 200 &&
        stuB.status === 200,
    )

    const placedA = await completePlacement(call, stuA.cookie, '数学', '7')
    const lessonA = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stuA.cookie,
      body: { pathItemId: placedA.pathItemId, subject: '数学', grade: '7', studentId: createdB.json.studentId },
    })
    assert(
      '开课忽略外来 studentId',
      lessonA.status === 200 && lessonA.json?.lessonId,
      JSON.stringify(lessonA.json),
    )

    const stolenLesson = await call(`/api/edu/lessons/${lessonA.json.lessonId}`, { cookie: stuB.cookie })
    assert(
      'IDOR 课次 403/404',
      stolenLesson.status === 403 || stolenLesson.status === 404,
      JSON.stringify(stolenLesson.json),
    )
    const stolenEvents = await call(`/api/edu/lessons/${lessonA.json.lessonId}/events`, { cookie: stuB.cookie })
    assert(
      'IDOR 课事件 403/404',
      stolenEvents.status === 403 || stolenEvents.status === 404,
      JSON.stringify(stolenEvents.json),
    )

    const parentAdvance = await call(`/api/edu/lessons/${lessonA.json.lessonId}/advance`, {
      method: 'POST',
      cookie: parentA.cookie,
      body: { utterance: '改 phase' },
    })
    assert(
      '家长 POST advance 拒绝',
      parentAdvance.status === 403 && parentAdvance.json?.error?.code === 'AUTHZ_DENIED',
      JSON.stringify(parentAdvance.json),
    )
    const parentPhase = await call(`/api/edu/lessons/${lessonA.json.lessonId}`, {
      method: 'PUT',
      cookie: parentA.cookie,
      body: { phase: 'ended' },
    })
    assert('无改 phase 接口', parentPhase.status === 404 || parentPhase.status === 403, String(parentPhase.status))
    const parentCreate = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: parentA.cookie,
      body: { subject: '数学', grade: '7' },
    })
    assert('家长开课拒绝', parentCreate.status === 403, JSON.stringify(parentCreate.json))

    const secondItem = placedA.items.find(row => row.pathItemId !== placedA.pathItemId)
    const second = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stuA.cookie,
      body: { pathItemId: secondItem?.pathItemId || placedA.pathItemId, subject: '数学', grade: '7' },
    })
    assert(
      '双开课 409',
      second.status === 409 && second.json?.error?.code === 'ORCH_CONCURRENT_LESSON',
      JSON.stringify(second.json),
    )

    await call(`/api/edu/lessons/${lessonA.json.lessonId}/end`, { method: 'POST', cookie: stuA.cookie })
    const todayA = await call('/api/edu/path/today', { cookie: stuA.cookie })
    const item1 = todayA.json?.items?.[0]
    const item2 = todayA.json?.items?.[1] || todayA.json?.items?.[0]
    const [p1, p2] = await Promise.all([
      call('/api/edu/lessons', { method: 'POST', cookie: stuA.cookie, body: { pathItemId: item1?.pathItemId } }),
      call('/api/edu/lessons', { method: 'POST', cookie: stuA.cookie, body: { pathItemId: item2?.pathItemId } }),
    ])
    const okCount = [p1, p2].filter(r => r.status === 200).length
    const conflictCount = [p1, p2].filter(
      r => r.status === 409 && r.json?.error?.code === 'ORCH_CONCURRENT_LESSON',
    ).length
    assert('并发开课仅一节', okCount === 1 && conflictCount === 1, JSON.stringify([p1.status, p2.status]))
    const liveId = p1.status === 200 ? p1.json.lessonId : p2.json.lessonId
    await call(`/api/edu/lessons/${liveId}/end`, { method: 'POST', cookie: stuA.cookie })

    const placedB = await completePlacement(call, stuB.cookie, '数学', '7')
    const lessonB = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stuB.cookie,
      body: { pathItemId: placedB.pathItemId, subject: '数学', grade: '7' },
    })
    await call(`/api/edu/lessons/${lessonB.json.lessonId}/end`, { method: 'POST', cookie: stuB.cookie })
    const listB = await call('/api/edu/reports', { cookie: parentB.cookie })
    const reportB = listB.json?.items?.[0]
    const stolenReport = await call(`/api/edu/reports/${reportB?.id}`, { cookie: parentA.cookie })
    assert(
      'IDOR 报告 403/404',
      Boolean(reportB) && (stolenReport.status === 404 || stolenReport.status === 403),
      JSON.stringify(stolenReport.json),
    )
    const sneak = await call(`/api/edu/reports?studentId=${encodeURIComponent(createdB.json.studentId)}&q=数学`, {
      cookie: parentA.cookie,
    })
    const sneakIds = (sneak.json?.items || []).map(item => item.id)
    assert(
      'studentId 查询不串户',
      sneak.status === 200 && !sneakIds.includes(reportB.id),
      JSON.stringify(sneak.json),
    )
    const flood = await call('/api/edu/reports?limit=99999', { cookie: parentA.cookie })
    assert(
      '列表 LIMIT 封顶 50',
      flood.status === 200 && Array.isArray(flood.json?.items) && flood.json.items.length <= 50,
      String(flood.json?.items?.length),
    )
    const injected = await call("/api/edu/reports?q=%27)%3BDROP%20TABLE%20reports%3B--", {
      cookie: parentA.cookie,
    })
    assert('注入搜索不 500', injected.status === 200 && Array.isArray(injected.json?.items), JSON.stringify(injected.json))

    const consult = await call('/api/edu/consult', { method: 'POST', cookie: parentA.cookie })
    const consultId = consult.json?.error?.consultId
    const stolenConsult = await call(`/api/edu/consult/${consultId}`, { cookie: parentB.cookie })
    assert(
      'IDOR 咨询 403/404',
      Boolean(consultId) && (stolenConsult.status === 404 || stolenConsult.status === 403),
      JSON.stringify(stolenConsult.json),
    )
    const stuConsult = await call('/api/edu/consult', { method: 'POST', cookie: stuA.cookie })
    assert('学生开咨询拒绝', stuConsult.status === 403, JSON.stringify(stuConsult.json))

    const huge = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'x'.repeat(4.5 * 1024 * 1024), password: 'secret12', role: 'student' },
    })
    assert('巨包 JSON 拒收', huge.status === 413 || huge.status >= 400, String(huge.status))

    const upload = await call('/api/upload/audio', {
      method: 'POST',
      headers: { Authorization: 'Bearer ops-token', 'Content-Type': 'audio/wav' },
      raw: Buffer.from('RIFF kid_ct_a'),
    })
    const url = String(upload.json?.data?.url || '')
    assert(
      'uploads URL 无学生真名',
      upload.status === 200 && /\/uploads\/[0-9a-f-]{36}\.wav$/i.test(url) && !url.includes('kid_ct_a'),
      url || JSON.stringify(upload.json),
    )
  } finally {
    server.kill()
  }

  const failed = results.filter(r => !r.ok).length
  console.log(`\nedu-contract ${failed ? 'FAIL' : 'PASS'} ${results.length - failed}/${results.length}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
