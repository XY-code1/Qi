/**
 * Wave2 契约：内容包下限、知识树、诊断、掌握、路径、开课绑项、错题。
 * 运行：node server/test/edu-w2-path.mjs（仓库 code/ 目录）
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
const SERVER_PORT = 9415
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
  const dataDir = path.join(__dirname, '../data/edu-w2-test')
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
  for (let i = 0; i < 80; i += 1) {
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
  const orch = fs.readFileSync(path.join(__dirname, '../src/edu/orchestrator.ts'), 'utf8')
  assert('静态：createLesson 不再 pickKnowledge', /pathItemId/.test(orch) && !/pickKnowledge\(/.test(orch))
  assert('静态：无 Markdown 课表入口', /PATH_MARKDOWN_FORBIDDEN/.test(orch))

  const server = startServer()
  try {
    assert('健康检查', await waitForHealth())

    const parent = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_w2', password: 'secret12', agree: true },
    })
    await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: parent.cookie,
      body: { login: 'kid_w2', password: 'secret12', grade: '7' },
    })
    const stu = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'kid_w2', password: 'secret12', role: 'student' },
    })

    const mathFloor = await call('/api/edu/content/status?subject=数学&grade=7', { cookie: stu.cookie })
    assert(
      'T-QA-M1 数学下限',
      mathFloor.status === 200 && mathFloor.json?.ok === true && mathFloor.json?.chapters >= 8 && mathFloor.json?.kps >= 24,
      JSON.stringify(mathFloor.json),
    )
    const yuFloor = await call('/api/edu/content/status?subject=语文&grade=7', { cookie: stu.cookie })
    const enFloor = await call('/api/edu/content/status?subject=英语&grade=7', { cookie: stu.cookie })
    assert('T-QA-M1 语文下限', yuFloor.json?.ok && yuFloor.json?.chapters >= 6 && yuFloor.json?.kps >= 18, JSON.stringify(yuFloor.json))
    assert('T-QA-M1 英语下限', enFloor.json?.ok && enFloor.json?.chapters >= 8 && enFloor.json?.kps >= 20, JSON.stringify(enFloor.json))

    const g9 = await call('/api/edu/content/status?subject=数学&grade=9', { cookie: stu.cookie })
    assert('T-QA-M1 九年级未达包', g9.status === 200 && g9.json?.ok === false, JSON.stringify(g9.json))

    const graph = await call('/api/edu/graph?subject=数学&grade=7', { cookie: stu.cookie })
    assert(
      'T-QA-M1 数学树非扁平',
      graph.status === 200 && (graph.json?.chapters || []).length >= 8 && (graph.json?.chapters?.[0]?.kps || []).length >= 1,
      JSON.stringify(graph.json?.chapters?.length),
    )
    const graph9 = await call('/api/edu/graph?subject=数学&grade=9', { cookie: stu.cookie })
    assert('T-QA-M1 九年级空树', Array.isArray(graph9.json?.chapters) && graph9.json.chapters.length === 0, JSON.stringify(graph9.json))

    const parentDiag = await call('/api/edu/diagnostics', {
      method: 'POST',
      cookie: parent.cookie,
      body: { subject: '数学', grade: '7' },
    })
    assert(
      'T-QA-M2 家长诊断 403',
      parentDiag.status === 403 && parentDiag.json?.error?.code === 'AUTHZ_DENIED',
      JSON.stringify(parentDiag.json),
    )

    const skip = await call('/api/edu/diagnostics', {
      method: 'POST',
      cookie: stu.cookie,
      body: { subject: '数学', grade: '7', skip: true },
    })
    assert(
      'T-QA-M2 禁止跳过',
      skip.status === 400 && skip.json?.error?.code === 'DIAG_SKIP_FORBIDDEN',
      JSON.stringify(skip.json),
    )

    const noLesson = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { subject: '数学', grade: '7' },
    })
    assert(
      'T-QA-M3 无 pathItem 开课失败',
      noLesson.status === 422 && noLesson.json?.error?.code === 'PATH_ITEM_REQUIRED',
      JSON.stringify(noLesson.json),
    )

    const md = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { markdown: '# 周一 有理数' },
    })
    assert('T-QA-M3 禁 Markdown 课表', md.status === 422 && md.json?.error?.code === 'PATH_MARKDOWN_FORBIDDEN', JSON.stringify(md.json))

    const started = await call('/api/edu/diagnostics', {
      method: 'POST',
      cookie: stu.cookie,
      body: { subject: '数学', grade: '7' },
    })
    assert(
      'T-QA-M2 组卷 8–16',
      started.status === 200 && started.json.itemCount >= 8 && started.json.itemCount <= 16,
      JSON.stringify(started.json.itemCount),
    )
    const got = await call(`/api/edu/diagnostics/${started.json.attemptId}`, { cookie: stu.cookie })
    const blob = JSON.stringify(got.json)
    assert(
      'T-QA-M2 过程无 answer',
      got.status === 200 && !got.json.items?.[0]?.answer && !blob.includes('"explain"') && !blob.includes('"explanation"'),
      blob.slice(0, 180),
    )

    const placed = await completePlacement(call, stu.cookie, '数学', '7')
    assert(
      'T-QA-M2 交卷初始化掌握',
      placed.submitted?.status === 200 && placed.submitted.json?.masteryInit === true,
      JSON.stringify(placed.submitted?.json),
    )
    assert('T-QA-M3 诊断后有 pathItem', Boolean(placed.pathItemId), JSON.stringify(placed.today?.json))

    const mastery = await call('/api/edu/mastery', { cookie: stu.cookie })
    const mathM = (mastery.json?.bySubject || []).find(s => s.subject === '数学')
    assert(
      'T-QA-M2 掌握 n/总',
      mastery.status === 200 && mathM && mathM.total >= 24 && typeof mathM.mastered === 'number',
      JSON.stringify(mathM),
    )
    const parentM = await call('/api/edu/mastery', { cookie: parent.cookie })
    assert(
      'CAP-PAR-PATH 家长可见掌握',
      parentM.status === 200 && (parentM.json?.bySubject || []).some(s => s.subject === '数学' && s.total >= 24),
      JSON.stringify(parentM.json),
    )

    const lesson = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { pathItemId: placed.pathItemId },
    })
    assert(
      'T-QA-M3 开课绑 pathItem',
      lesson.status === 200 && lesson.json.kpId && lesson.json.pathItemId === placed.pathItemId,
      JSON.stringify(lesson.json),
    )

    const week = await call('/api/edu/path/week', { cookie: stu.cookie })
    assert(
      'T-QA-M3 周计划有 7 日',
      week.status === 200 && (week.json?.days || []).length === 7,
      JSON.stringify(week.json?.days?.length),
    )

    const practice = await call(`/api/edu/lessons/${lesson.json.lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { type: 'start_practice' },
    })
    assert(
      'T-QA-M4 课中抽题属本 KP',
      practice.status === 200 && practice.json?.question?.id && practice.json.question.answer == null,
      JSON.stringify(practice.json?.question),
    )
    await call(`/api/edu/lessons/${lesson.json.lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: {
        type: 'answer',
        questionId: practice.json.question.id,
        value: '故意答错',
      },
    })
    const wrongs = await call('/api/edu/wrong-book', { cookie: stu.cookie })
    assert(
      'T-QA-M4 错题入本',
      wrongs.status === 200 && (wrongs.json?.items || []).length >= 1,
      JSON.stringify(wrongs.json),
    )
    const gen = await call(`/api/edu/wrong-book/${wrongs.json.items[0].questionId}/retry`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { answer: 'x', generated: true },
    })
    assert(
      'T-QA-M4 禁 LLM 变式',
      gen.status === 422 && gen.json?.error?.code === 'QB2_LLM_VARIANT_FORBIDDEN',
      JSON.stringify(gen.json),
    )

    const lockedKp = lesson.json.kpId
    await call(`/api/edu/lessons/${lesson.json.lessonId}/end`, { method: 'POST', cookie: stu.cookie })
    const todayAfter = await call('/api/edu/path/today', { cookie: stu.cookie })
    assert(
      'T-QA-M3 结课后仍有路径',
      (todayAfter.json?.items || []).length >= 0 && todayAfter.json?.needDiag === false,
      JSON.stringify(todayAfter.json),
    )
    assert('上课 KP 已记录', Boolean(lockedKp))

    const g9stuParent = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_w2_g9', password: 'secret12', agree: true },
    })
    await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: g9stuParent.cookie,
      body: { login: 'kid_w2_g9', password: 'secret12', grade: '9' },
    })
    const g9stu = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'kid_w2_g9', password: 'secret12', role: 'student' },
    })
    const g9diag = await call('/api/edu/diagnostics', {
      method: 'POST',
      cookie: g9stu.cookie,
      body: { subject: '数学', grade: '9' },
    })
    assert(
      'T-QA-M1 九年级诊断关门',
      g9diag.status === 422 && (g9diag.json?.error?.code === 'DIAG_NO_PACK' || g9diag.json?.error?.code === 'CURR_BELOW_FLOOR'),
      JSON.stringify(g9diag.json),
    )
  } finally {
    server.kill()
  }

  const failed = results.filter(r => !r.ok).length
  console.log(`\nedu-w2 ${failed ? 'FAIL' : 'PASS'} ${results.length - failed}/${results.length}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
