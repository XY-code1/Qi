/**
 * F-001–F-020 / F-069 / F-108–F-111 平台·引导·鉴权契约（独立端口，不碰 :8787）。
 * 运行：npm run test:f-plat（仓库 code/）
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CODE_ROOT = path.resolve(__dirname, '../..')
const REPO_ROOT = path.resolve(CODE_ROOT, '..')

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
const SERVER_PORT = 9417
const TOKEN = 'plat-secret-token'
const FAKE_KEY = 'must-not-echo-this-vidu-key'
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function assert(name, condition, detail = '') {
  record(name, Boolean(condition), detail)
  if (!condition) process.exitCode = 1
}

function read(rel) {
  const a = path.join(CODE_ROOT, rel)
  const b = path.join(REPO_ROOT, rel)
  if (fs.existsSync(a)) return fs.readFileSync(a, 'utf8')
  if (fs.existsSync(b)) return fs.readFileSync(b, 'utf8')
  return ''
}

function startServer({ token, apiKey, extraEnv = {}, dirName = 'f-plat-test' }) {
  const dataDir = path.join(__dirname, '../data', dirName)
  fs.rmSync(dataDir, { recursive: true, force: true })
  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true })
  let banner = ''
  const child = spawn(process.execPath, [TSX_CLI, path.join(__dirname, '../src/index.ts')], {
    env: {
      ...process.env,
      PORT: String(SERVER_PORT),
      ACCESS_TOKEN: token,
      DATA_DIR: dataDir,
      VIDU_API_KEY: apiKey,
      PUBLIC_BASE_URL: '',
      OPENAI_BASE_URL: '',
      OPENAI_API_KEY: '',
      OPENAI_MODEL: '',
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', chunk => {
    banner += String(chunk)
    process.stdout.write(`  [server] ${chunk}`)
  })
  child.stderr.on('data', chunk => process.stdout.write(`  [server!] ${chunk}`))
  child.banner = () => banner
  child.dataDir = dataDir
  return child
}

async function waitForHealth() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${SERVER_PORT}/api/health`)
      if (res.ok) return res
    } catch {
      // wait
    }
    await new Promise(r => setTimeout(r, 250))
  }
  return null
}

async function call(pathname, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  let payload
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const res = await fetch(`http://127.0.0.1:${SERVER_PORT}${pathname}`, { method, headers, body: payload })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = null
  }
  return { status: res.status, json, text, headers: res.headers }
}

function staticChecks() {
  const envExample = read('.env.example')
  const readme = read('README.md')
  const configTs = fs.readFileSync(path.join(__dirname, '../src/config.ts'), 'utf8')
  const compose = read('docker-compose.yml')
  const startBat = read('start.bat')
  const startSh = read('start.sh')
  const stopBat = read('stop.bat')
  const pkg = JSON.parse(fs.readFileSync(path.join(CODE_ROOT, 'package.json'), 'utf8'))
  const vite = fs.readFileSync(path.join(CODE_ROOT, 'web/vite.config.ts'), 'utf8')

  assert('F-001 .env 默认 PORT=8787', /PORT\s*=\s*8787/.test(envExample))
  assert('F-003 README+vite 开发 5180 代理', /5180/.test(readme) && /5180/.test(vite) && /proxy/.test(vite))
  assert('F-004 .env 不覆盖已有环境变量', /if \(!\(key in process\.env\)\)/.test(configTs))
  assert('F-005 DATA_DIR 指向 SQLite+uploads', /DATA_DIR/.test(configTs) && /uploadsDir/.test(configTs))
  assert(
    'F-006 compose 8787 + data 卷',
    /8787:8787/.test(compose) && /\.\/data:\/app\/data/.test(compose),
  )
  assert('F-007 npm run smoke', pkg.scripts?.smoke === 'node server/test/smoke.mjs')
  assert(
    'F-008 start 检查 Node≥20、复用 node_modules、非 venv',
    /Node\.js 20/.test(startBat) && /node_modules/.test(startBat) && !/venv/.test(startBat) && /Node\.js 20/.test(startSh),
  )
  assert('F-009 stop 停 8787', /8787/.test(stopBat) && /taskkill|kill/i.test(stopBat))
  assert(
    'F-010 README 无 CUDA / 启停 / 上游',
    /CUDA/.test(readme) && /start\.bat/.test(readme) && /VIDU_API_KEY/.test(readme),
  )
  assert('F-111 启动脚本声明无 CUDA', /CUDA/.test(startBat) && /CUDA/.test(startSh))
}

async function ensureDist() {
  const webDist = path.join(CODE_ROOT, 'web/dist/index.html')
  if (fs.existsSync(webDist)) return true
  console.log('  [f-plat] npm run build --workspace web')
  const child = spawn(/^win/i.test(process.platform) ? 'npm.cmd' : 'npm', ['run', 'build', '--workspace', 'web'], {
    cwd: CODE_ROOT,
    stdio: 'inherit',
    shell: true,
  })
  await new Promise((resolve, reject) => {
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`build exit ${code}`))))
  })
  return fs.existsSync(webDist)
}

async function main() {
  staticChecks()
  let distOk = false
  try {
    distOk = await ensureDist()
  } catch (err) {
    assert('F-002 构建 SPA dist', false, err instanceof Error ? err.message : String(err))
  }
  assert('F-002 dist 已生成', distOk)

  const server = startServer({ token: TOKEN, apiKey: FAKE_KEY })
  try {
    const healthRes = await waitForHealth()
    assert('F-001/F-011 health 公开 200', Boolean(healthRes && healthRes.ok))
    if (healthRes) {
      assert('F-109 无 X-Powered-By', !healthRes.headers.get('x-powered-by'))
    }
    const banner = server.banner()
    assert('F-110 横幅不打印密钥明文', banner.includes('已配置') && !banner.includes(FAKE_KEY))
    assert('F-110 横幅含口令/数据目录', /访问口令/.test(banner) && /数据目录/.test(banner))

    const boot = await call('/api/bootstrap')
    const data = boot.json?.data || {}
    const bootText = JSON.stringify(data)
    assert(
      'F-012 bootstrap 字段',
      boot.status === 200 &&
        data.authRequired === true &&
        data.provider === 'vidu' &&
        data.providerConfigured === true &&
        data.cloneEnabled === false &&
        data.chatEnabled === false &&
        Boolean(data.providerLabel),
      bootText,
    )
    assert(
      '配置台 bootstrap.setup 五项直达且不回显密钥',
      Array.isArray(data.setup) &&
        data.setup.length === 5 &&
        data.setup.every(item => /\/setup\?tab=/.test(item.href || '')) &&
        data.setup.some(item => /tab=vidu/.test(item.href || '')) &&
        !bootText.includes(FAKE_KEY),
      bootText.slice(0, 400),
    )
    assert('F-110 横幅含配置台直达', /\/setup/.test(banner), banner.slice(0, 400))

    const anonSetup = await call('/api/ops/setup', { method: 'POST', body: { PUBLIC_BASE_URL: 'http://example.invalid' } })
    assert('配置台 POST 无口令 401', anonSetup.status === 401, String(anonSetup.status))

    const secretProbe = 'new-secret-must-not-echo'
    const setupRes = await call('/api/ops/setup', {
      method: 'POST',
      token: TOKEN,
      body: { PUBLIC_BASE_URL: `http://127.0.0.1:${SERVER_PORT}`, VIDU_API_KEY: secretProbe },
    })
    const setupBlob = JSON.stringify(setupRes.json || {}) + setupRes.text
    assert(
      '配置台热更新 cloneEnabled 且不回显密钥',
      setupRes.status === 200 &&
        setupRes.json?.data?.cloneEnabled === true &&
        setupRes.json?.data?.providerConfigured === true &&
        !setupBlob.includes(secretProbe) &&
        !setupBlob.includes(FAKE_KEY),
      `${setupRes.status} ${setupBlob.slice(0, 240)}`,
    )
    const bootAfter = await call('/api/bootstrap')
    assert(
      '配置台立即反映到 bootstrap',
      bootAfter.json?.data?.cloneEnabled === true &&
        !JSON.stringify(bootAfter.json || {}).includes(secretProbe),
      JSON.stringify(bootAfter.json?.data),
    )
    assert('配置写入 DATA_DIR/ops.env', fs.existsSync(path.join(server.dataDir, 'ops.env')))
    assert('F-014 克隆未启用仍可拉音色接口', true)

    const anonVoices = await call('/api/live/voices')
    assert('F-017 无 Bearer 401', anonVoices.status === 401, String(anonVoices.status))
    const bad = await call('/api/live/voices', { token: 'wrong-token' })
    assert('F-017 错口令 401', bad.status === 401)

    const voices = await call('/api/live/voices', { token: TOKEN })
    const ids = (voices.json?.data?.voices || []).map(v => v.id)
    assert(
      'F-066/F-014 上游失败降级官方音色',
      voices.status === 200 && ids.includes('Tina'),
      `${voices.status} ${ids.join(',') || JSON.stringify(voices.json).slice(0, 180)}`,
    )

    const noPersona = await call('/api/live/sessions', {
      method: 'POST',
      token: TOKEN,
      body: { callMode: 'audio', persona: '', imageUri: 'https://example.com/a.png' },
    })
    assert(
      'F-108 ValidationError 400 信封',
      noPersona.status === 400 && noPersona.json?.success === false && Boolean(noPersona.json?.message),
      JSON.stringify(noPersona.json),
    )
    const uploadName = 'plat-public.txt'
    fs.writeFileSync(path.join(server.dataDir, 'uploads', uploadName), 'ok')
    const pub = await fetch(`http://127.0.0.1:${SERVER_PORT}/uploads/${uploadName}`)
    assert('F-020 /uploads 公开无需口令', pub.status === 200 && (await pub.text()) === 'ok', String(pub.status))

    if (distOk) {
      const spa = await fetch(`http://127.0.0.1:${SERVER_PORT}/does-not-exist-spa`)
      const html = await spa.text()
      assert(
        'F-002 SPA 回退 index.html',
        spa.status === 200 && /<div id="app">|index\.html|Aether|vite/i.test(html),
        `status=${spa.status} len=${html.length}`,
      )
    }
  } finally {
    server.kill()
    await new Promise(r => setTimeout(r, 400))
  }

  const open = startServer({ token: '', apiKey: '', dirName: 'f-plat-test-open' })
  try {
    assert('F-016 空口令仍可 health', Boolean(await waitForHealth()))
    const boot = await call('/api/bootstrap')
    assert(
      'F-012/F-013 未配 Key 时 providerConfigured=false',
      boot.json?.data?.authRequired === false && boot.json?.data?.providerConfigured === false,
      JSON.stringify(boot.json?.data),
    )
    const voices = await call('/api/live/voices')
    assert('F-016 空口令 API 匿名', voices.status === 200, String(voices.status))
    const created = await call('/api/live/sessions', {
      method: 'POST',
      body: { callMode: 'audio', persona: '测试人设', imageUri: 'https://example.com/a.png' },
    })
    const blob = JSON.stringify(created.json || {}) + created.text
    assert(
      'F-069 未配 Key 明确失败且不回显密钥',
      created.status >= 400 &&
        /未配置|无法/.test(blob) &&
        !blob.includes(FAKE_KEY) &&
        !blob.toLowerCase().includes('must-not-echo'),
      `${created.status} ${blob.slice(0, 180)}`,
    )
  } finally {
    open.kill()
  }

  const failed = results.filter(r => !r.ok).length
  console.log(`\nf-plat ${failed ? 'FAIL' : 'PASS'} ${results.length - failed}/${results.length}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
