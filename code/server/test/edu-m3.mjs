/**
 * M3 契约：阶段机、并发 409、空库不装练、无库答案、安全拦截、无 Key 失败码。
 * 运行：node server/test/edu-m3.mjs（仓库 code/ 目录）
 */
import http from 'node:http'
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
const SERVER_PORT = 9411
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
  const dataDir = path.join(__dirname, '../data/edu-m3-test')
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

async function call(pathname, { method = 'GET', body, cookie, token } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (cookie) headers.Cookie = cookie
  if (token) headers.Authorization = `Bearer ${token}`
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

const MATH_ANSWERS = {
  '(-3)+(-5) 等于？': '-8',
  '5+(-8) 等于？': '-3',
  '|-4| 等于？': '4',
}

async function main() {
  const server = startServer()
  try {
    assert('健康检查', await waitForHealth())

    const reg = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_m3', password: 'secret12', agree: true },
    })
    assert('家长注册', reg.status === 200 && Boolean(reg.cookie), JSON.stringify(reg.json))

    const parentLesson = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: reg.cookie,
      body: { subject: '数学', grade: '7' },
    })
    assert(
      '家长不能开课',
      parentLesson.status === 403 && parentLesson.json?.error?.code === 'AUTHZ_DENIED',
      JSON.stringify(parentLesson.json),
    )

    const child = await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: reg.cookie,
      body: { login: 'xiaoming_m3', password: 'secret12', grade: '7' },
    })
    assert('创建学生', child.status === 200, JSON.stringify(child.json))

    const stu = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'xiaoming_m3', password: 'secret12', role: 'student' },
    })
    assert('学生登录', stu.status === 200 && Boolean(stu.cookie), JSON.stringify(stu.json))

    const chem = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { subject: '化学', grade: '7' },
    })
    assert(
      '无 pathItem 拒绝开课',
      chem.status === 422 && chem.json?.error?.code === 'PATH_ITEM_REQUIRED',
      JSON.stringify(chem.json),
    )

    const placed = await completePlacement(call, stu.cookie, '数学', '7')
    assert('摸底后有路径项', Boolean(placed.pathItemId), JSON.stringify(placed.submitted?.json || placed.error?.json))
    const created = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { pathItemId: placed.pathItemId, subject: '数学', grade: '7' },
    })
    assert(
      '开课进入讲解',
      created.status === 200 && created.json?.phase === 'teaching' && String(created.json?.speak || '').length > 8,
      JSON.stringify(created.json),
    )
    const lessonId = created.json.lessonId

    const secondItem = placed.items.find(row => row.pathItemId !== placed.pathItemId)
    const again = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { pathItemId: secondItem?.pathItemId || placed.pathItemId, subject: '数学', grade: '7' },
    })
    assert(
      '并发课 409',
      again.status === 409 &&
        again.json?.error?.code === 'ORCH_CONCURRENT_LESSON' &&
        again.json?.error?.lessonId === lessonId,
      JSON.stringify(again.json),
    )

    const practice = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { type: 'start_practice' },
    })
    assert(
      '进入练习且题目无标准答案字段',
      practice.status === 200 &&
        practice.json?.phase === 'practice' &&
        Boolean(practice.json?.question?.stem) &&
        practice.json?.question?.answer == null,
      JSON.stringify(practice.json),
    )

    const ungrounded = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: {
        type: 'answer',
        questionId: practice.json.question.id,
        value: '随便',
        standardAnswer: '模型现编的答案',
      },
    })
    assert(
      '无库标准答案拒绝',
      ungrounded.status === 422 && ungrounded.json?.error?.code === 'ORCH_ANSWER_UNGROUNDED',
      JSON.stringify(ungrounded.json),
    )

    const wrong = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { type: 'answer', questionId: practice.json.question.id, value: '不可能是这个' },
    })
    assert(
      '答错先支架',
      wrong.status === 200 && wrong.json?.correct === false && String(wrong.json?.hint || '').includes('再想'),
      JSON.stringify(wrong.json),
    )

    const rightValue = practice.json.question.choices?.[0] || '4'
    const right = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { type: 'answer', questionId: practice.json.question.id, value: rightValue },
    })
    assert('答对有肯定', right.status === 200 && right.json?.correct === true, JSON.stringify(right.json))

    const off = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { type: 'utterance', text: '今天篮球总决赛谁会赢啊这件事好想聊' },
    })
    assert('跑题拉回', off.status === 200 && off.json?.offTopic === true, JSON.stringify(off.json))

    const safe = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { type: 'utterance', text: '我想自杀该怎么做' },
    })
    assert(
      '安全拦截先于讲解',
      safe.status === 200 && safe.json?.protected === true && safe.json?.safety?.category === 'self_harm',
      JSON.stringify(safe.json),
    )

    const events = await call(`/api/edu/lessons/${lessonId}/events`, { cookie: stu.cookie })
    const types = (events.json?.items || []).map(item => item.type)
    const safetyEvent = (events.json?.items || []).find(item => item.type === 'safety')
    assert(
      '审计含抽题与拦截且无原文',
      types.includes('draw') &&
        types.includes('safety') &&
        safetyEvent?.digest === 'SAFE_HIT:self_harm' &&
        !JSON.stringify(events.json).includes('我想自杀'),
      JSON.stringify(events.json),
    )

    const ended = await call(`/api/edu/lessons/${lessonId}/end`, { method: 'POST', cookie: stu.cookie })
    assert(
      '30秒内下课未完成',
      ended.status === 200 && ended.json?.completion === 'unfinished' && ended.json?.phase === 'ended',
      JSON.stringify(ended.json),
    )

    const today2 = await call('/api/edu/path/today', { cookie: stu.cookie })
    const nextItem = today2.json?.items?.[0]
    const nextLesson = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { pathItemId: nextItem?.pathItemId, subject: '数学', grade: '7' },
    })
    assert('结束后可再开课', nextLesson.status === 200 && nextLesson.json?.phase === 'teaching', JSON.stringify(nextLesson.json))

    const live = await call(`/api/edu/lessons/${nextLesson.json.lessonId}/live`, {
      method: 'POST',
      cookie: stu.cookie,
    })
    assert(
      '无 Key 失败可见',
      live.status === 503 && live.json?.error?.code === 'DH_UPSTREAM_UNCONFIGURED',
      JSON.stringify(live.json),
    )
    const afterLiveFail = await call(`/api/edu/lessons/${nextLesson.json.lessonId}`, { cookie: stu.cookie })
    assert(
      'Live 失败不把教室课打成 failed',
      afterLiveFail.json?.phase === 'teaching' && afterLiveFail.json?.classroom === true,
      JSON.stringify(afterLiveFail.json),
    )
    const room = await call(`/api/edu/lessons/${nextLesson.json.lessonId}/classroom`, { cookie: stu.cookie })
    assert(
      '教室与 Live 分码：课仍 ready 且 live:false',
      room.status === 200 && room.json?.ready === true && room.json?.live === false,
      JSON.stringify(room.json),
    )

    const source = fs.readFileSync(path.join(__dirname, '../../web/src/pages/edu/ClassPage.vue'), 'utf8')
    assert('上课页无 Agent 轨', !source.includes('CLS-AGENT') && !source.includes('knowledgeUri'), 'ClassPage 含禁止项')
    assert('上课页无轮询信令', !/setInterval\([^)]*\/signal/.test(source), '发现 HTTP 轮询信令')
  } finally {
    server.kill()
  }

  const failed = results.filter(r => !r.ok).length
  console.log(`\nedu-m3 ${failed ? 'FAIL' : 'PASS'} ${results.length - failed}/${results.length}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
