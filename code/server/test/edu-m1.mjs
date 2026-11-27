/**
 * M1 契约：注册同意、登录、第二孩、学生拉报告 403、未登录 reports 401。
 * 运行：node server/test/edu-m1.mjs（仓库 code/ 目录）
 */
import http from 'node:http'
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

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
const SERVER_PORT = 9410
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
  const dataDir = path.join(__dirname, '../data/edu-m1-test')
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

async function main() {
  const server = startServer()
  try {
    assert('健康检查', await waitForHealth())

    const unauth = await call('/api/edu/reports')
    assert(
      '未登录报告 401',
      unauth.status === 401 && unauth.json?.error?.code === 'AUTHZ_UNAUTHENTICATED',
      JSON.stringify(unauth.json),
    )

    const opsLogin = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'ops', password: 'ops123456' },
    })
    assert('运维免选角色登录', opsLogin.status === 200 && opsLogin.json?.role === 'ops', JSON.stringify(opsLogin.json))
    const adminUsers = await call('/api/edu/admin/users', { cookie: opsLogin.cookie })
    assert(
      '运维可列账号',
      adminUsers.status === 200 && Array.isArray(adminUsers.json) && adminUsers.json.some(u => u.role === 'ops'),
      JSON.stringify(adminUsers.json),
    )
    const opsLive = await call('/api/live/sessions?limit=1', { cookie: opsLogin.cookie })
    assert('运维会话可调 live API', opsLive.status === 200, String(opsLive.status))
    const opsToday = await call('/api/edu/path/today', { cookie: opsLogin.cookie })
    assert('登录后可进教学路径', opsToday.status === 200, JSON.stringify(opsToday.json))

    const noAgree = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'p1', password: 'secret1', agree: false },
    })
    assert(
      '未同意不可注册',
      noAgree.status === 422 && noAgree.json?.error?.code === 'ROLE_AGREE_REQUIRED',
      JSON.stringify(noAgree.json),
    )

    const reg = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_li', password: 'secret12', agree: true },
    })
    assert('家长注册', reg.status === 200 && reg.json?.role === 'parent' && Boolean(reg.cookie), JSON.stringify(reg.json))

    const bad = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'parent_li', password: 'wrong-password', role: 'parent' },
    })
    assert('错凭据', bad.status === 401 && bad.json?.error?.code === 'ROLE_BAD_CREDENTIALS', JSON.stringify(bad.json))

    const stuAsParent = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'parent_li', password: 'secret12', role: 'student' },
    })
    assert('家长凭据不能进学生角色', stuAsParent.status === 401, JSON.stringify(stuAsParent.json))

    const child = await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: reg.cookie,
      body: { login: 'xiaoming', password: 'secret12', grade: '7' },
    })
    assert('创建学生', child.status === 200 && Boolean(child.json?.studentId), JSON.stringify(child.json))

    const second = await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: reg.cookie,
      body: { login: 'xiaohong', password: 'secret12', grade: '8' },
    })
    assert(
      '第二孩拒绝',
      second.status === 409 && second.json?.error?.code === 'ROLE_SECOND_CHILD',
      JSON.stringify(second.json),
    )

    const stuLogin = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'xiaoming', password: 'secret12' },
    })
    assert('学生免选角色登录', stuLogin.status === 200 && stuLogin.json?.role === 'student', JSON.stringify(stuLogin.json))

    const stolenAdmin = await call('/api/edu/admin/users', { cookie: stuLogin.cookie })
    assert(
      '学生不能进权限管理',
      stolenAdmin.status === 403 && stolenAdmin.json?.error?.code === 'AUTHZ_DENIED',
      JSON.stringify(stolenAdmin.json),
    )

    const stolen = await call('/api/edu/reports', { cookie: stuLogin.cookie })
    assert(
      '学生拉报告 403',
      stolen.status === 403 && stolen.json?.error?.code === 'AUTHZ_DENIED',
      JSON.stringify(stolen.json),
    )

    const parentList = await call('/api/edu/reports', { cookie: reg.cookie })
    assert('家长报告空列表', parentList.status === 200 && Array.isArray(parentList.json?.items), JSON.stringify(parentList.json))

    const subjects = await call('/api/edu/subjects', { cookie: stuLogin.cookie })
    const ready = (subjects.json || []).filter(s => s.ready).map(s => s.subject)
    assert(
      '语数英预置包就绪',
      subjects.status === 200 && ready.includes('语文') && ready.includes('数学') && ready.includes('英语'),
      JSON.stringify(ready),
    )
    const physics = (subjects.json || []).find(s => s.subject === '物理')
    assert('无包科目 ready=false', physics && physics.ready === false, JSON.stringify(physics))

    const badCsv = await call('/api/edu/import', {
      method: 'POST',
      cookie: reg.cookie,
      body: { csv: '题干,答案\n1,2\n' },
    })
    assert(
      '导入缺列全拒绝',
      badCsv.status === 422 && String(badCsv.json?.error?.message || '').includes('缺必填列'),
      JSON.stringify(badCsv.json),
    )
    const goodCsv = await call('/api/edu/import', {
      method: 'POST',
      cookie: reg.cookie,
      body: {
        csv: '学科,年级,知识点,题干,答案,解析\n物理,7,力,牛顿第一定律强调什么？,惯性,物体保持运动状态。\n',
      },
    })
    assert('合法导入计数', goodCsv.status === 200 && goodCsv.json?.n === 1, JSON.stringify(goodCsv.json))
    const after = await call('/api/edu/subjects', { cookie: stuLogin.cookie })
    const phy2 = (after.json || []).find(s => s.subject === '物理')
    assert('导入后物理可抽', phy2 && phy2.questionCount >= 1, JSON.stringify(phy2))

    const ops = await call('/api/bootstrap')
    assert('运维 bootstrap 仍公开', ops.status === 200, String(ops.status))

    const liveDenied = await call('/api/live/sessions?limit=1')
    assert('无 ACCESS_TOKEN 不能打运维 live', liveDenied.status === 401, String(liveDenied.status))
  } finally {
    server.kill()
  }

  const failed = results.filter(r => !r.ok).length
  console.log(`\nedu-m1 ${failed ? 'FAIL' : 'PASS'} ${results.length - failed}/${results.length}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
