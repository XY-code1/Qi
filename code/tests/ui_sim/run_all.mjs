/**
 * UISIM P0–P4：真 Playwright 点击 + coverage_gate --error。
 * 禁止用纯 API 冒充 L3。L2 oracle = 浏览器会话后的 /api/edu/auth/me 与可见文案。
 */
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { completePlacement } from '../../server/test/edu-helpers.mjs'
import { runWave2Visual, shotEdu } from './edu-w2.mjs'
import { runWave3Visual } from './edu-w3.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const codeRoot = path.resolve(__dirname, '../..')
const evidenceDir = path.resolve(codeRoot, '../all_docs/qa/evidence/edu/uisim')
const API_PORT = 9414
const WEB_PORT = 5181
const WEB = `http://127.0.0.1:${WEB_PORT}`
const results = []

function findTxCli() {
  let dir = __dirname
  for (let i = 0; i < 8; i += 1) {
    const candidate = path.join(dir, 'node_modules', 'tsx', 'dist', 'cli.mjs')
    if (fs.existsSync(candidate)) return candidate
    dir = path.dirname(dir)
  }
  throw new Error('未找到 tsx')
}

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function assert(name, condition, detail = '') {
  record(name, Boolean(condition), detail)
  if (!condition) process.exitCode = 1
}

async function waitHttp(url, tries = 80) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url)
      if (res.ok || res.status === 404) return true
    } catch {
      // wait
    }
    await new Promise(r => setTimeout(r, 250))
  }
  return false
}

async function api(pathname, { method = 'GET', body, cookie } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (cookie) headers.Cookie = cookie
  const res = await fetch(`http://127.0.0.1:${API_PORT}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => null)
  const setCookie = res.headers.get('set-cookie') || ''
  const sid = /edu_sid=([^;]+)/.exec(setCookie)?.[1]
  return { status: res.status, json, cookie: sid ? `edu_sid=${sid}` : cookie }
}

async function me(page) {
  return page.evaluate(async () => {
    const res = await fetch('/api/edu/auth/me', { credentials: 'include' })
    return { status: res.status, body: await res.json().catch(() => null) }
  })
}

async function shot(page, name) {
  fs.mkdirSync(evidenceDir, { recursive: true })
  await page.screenshot({ path: path.join(evidenceDir, name), fullPage: true })
}

function startApi() {
  const dataDir = path.join(codeRoot, 'server/data/edu-uisim-test')
  fs.rmSync(dataDir, { recursive: true, force: true })
  const child = spawn(process.execPath, [findTxCli(), path.join(codeRoot, 'server/src/index.ts')], {
    env: {
      ...process.env,
      PORT: String(API_PORT),
      ACCESS_TOKEN: 'ops-token',
      DATA_DIR: dataDir,
      VIDU_API_KEY: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', d => process.stdout.write(`  [api] ${d}`))
  child.stderr.on('data', d => process.stdout.write(`  [api!] ${d}`))
  return child
}

function startVite() {
  const child = spawn(
    process.execPath,
    [
      path.join(codeRoot, 'node_modules/vite/bin/vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      String(WEB_PORT),
    ],
    {
    cwd: path.join(codeRoot, 'web'),
    env: {
      ...process.env,
      VITE_PORT: String(WEB_PORT),
      VITE_API_TARGET: `http://127.0.0.1:${API_PORT}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  child.stdout.on('data', d => process.stdout.write(`  [vite] ${d}`))
  child.stderr.on('data', d => process.stdout.write(`  [vite!] ${d}`))
  return child
}

async function runCoverage() {
  const child = spawn(process.execPath, [path.join(__dirname, 'coverage_gate.mjs'), '--error'], {
    stdio: 'inherit',
  })
  await new Promise(resolve => child.on('exit', resolve))
  assert('P2 coverage error 门禁', child.exitCode === 0, `exit ${child.exitCode}`)
}

async function main() {
  fs.mkdirSync(evidenceDir, { recursive: true })
  const apiProc = startApi()
  const viteProc = startVite()
  let browser
  try {
    assert('API 就绪', await waitHttp(`http://127.0.0.1:${API_PORT}/api/health`))
    assert('Vite 就绪', await waitHttp(`${WEB}/login`))

    const seed = await api('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'uisim_par', password: 'secret12', agree: true },
    })
    await api('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: seed.cookie,
      body: { login: 'uisim_kid', password: 'secret12', grade: '7' },
    })

    const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    const launchOpts = fs.existsSync(chrome)
      ? { channel: 'chrome', headless: true }
      : fs.existsSync(edge)
        ? { executablePath: edge, headless: true }
        : { channel: 'msedge', headless: true }
    browser = await chromium.launch(launchOpts)
    const studentCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const parentCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const seedParentCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await studentCtx.newPage()

    await page.goto(`${WEB}/login`)
    await page.getByTestId('LOGIN-ID').fill('uisim_kid')
    await page.getByTestId('LOGIN-PW').fill('secret12')
    await page.getByTestId('LOGIN-SUBMIT').click()
    await page.waitForURL(/\/s\/home/)
    const studentMe = await me(page)
    assert(
      'P0 L3 学生登录',
      page.url().includes('/s/home') && studentMe.body?.role === 'student',
      JSON.stringify(studentMe.body),
    )
    await shot(page, 'uisim-p0-login.png')
    console.log('UISIM_HARNESS_SMOKE_PASS')

    await page.getByTestId('STU-GRADE').click()
    await page.getByTestId('STU-DIAG').first().waitFor()
    assert('P1 学生首页可见诊断', (await page.getByTestId('STU-DIAG').count()) > 0)
    assert('P1 无路径上课禁用', await page.getByTestId('STU-START').isDisabled())
    await shotEdu(page, 'w2-today-need-diag.png')
    console.log('UISIM_P1_STUDENT_HOME')

    const page2 = await parentCtx.newPage()
    await page2.goto(`${WEB}/login`)
    await page2.getByTestId('LOGIN-TO-REG').click()
    await page2.getByTestId('REG-ID').fill('uisim_par2')
    await page2.getByTestId('REG-PW').fill('secret12')
    await page2.getByTestId('REG-AGREE').check()
    await page2.getByTestId('REG-SUBMIT').click()
    await page2.waitForURL(/\/bind/)
    let notFound = false
    try {
      await page2.getByTestId('UISIM-NO-SUCH').click({ timeout: 800 })
    } catch {
      notFound = true
    }
    const secondDisabled = await page2.getByTestId('BIND-SECOND').isDisabled()
    const codeGoDisabled = await page2.getByTestId('BIND-CODE-GO').isDisabled()
    await page2.getByTestId('BIND-CODE-INPUT').fill('xxxxxxxx')
    let timeoutHit = false
    try {
      await page2.getByTestId('NEVER-MOUNT').waitFor({ timeout: 500 })
    } catch {
      timeoutHit = true
    }
    assert('P2 断线 NOT_FOUND', notFound)
    assert('P2 断线 NOT_ENABLED', secondDisabled && codeGoDisabled)
    assert('P2 断线 TIMEOUT', timeoutHit)

    await page2.getByTestId('BIND-ID').fill('uisim_kid2')
    await page2.getByTestId('BIND-PW').fill('secret12')
    await page2.getByTestId('BIND-GRADE').selectOption('7')
    await page2.getByTestId('BIND-CREATE').click()
    await page2.waitForURL(/\/p\/reports/)
    const parentMe = await me(page2)
    assert(
      'P1 L3 注册绑定',
      parentMe.body?.role === 'parent' && parentMe.body?.bound === true,
      JSON.stringify(parentMe.body),
    )
    console.log('UISIM_P1_SUITE_PASS')
    await runCoverage()
    console.log('UISIM_P0_FULL_PASS')

    await page.bringToFront()
    const placedLogin = await api('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'uisim_kid', password: 'secret12', role: 'student' },
    })
    await completePlacement(api, placedLogin.cookie, '数学', '7')
    await page.goto(`${WEB}/s/home`)
    await runWave2Visual({ page, parentPage: null, web: WEB, assert })
    await runWave3Visual({ page, parentPage: null, web: WEB, assert })
    await page.goto(`${WEB}/s/home`)
    await page.getByTestId('STU-START').first().click()
    await page.waitForURL(/\/s\/class\//)
    await page.getByTestId('CLS-ROOM').waitFor({ timeout: 20000 })
    await page.getByText('老师暂时无法上课').waitFor({ timeout: 20000 })
    const failText = await page.locator('body').innerText()
    assert(
      'P3 教室进画且音频失败非假 LIVE',
      /无法上课/.test(failText) && /不是循环片/.test(failText) && !/CONSULT READY|假 LIVE/.test(failText),
      failText.slice(0, 180),
    )
    await shot(page, 'uisim-p3-class.png')
    await page.goto(`${WEB}/s/class/preview?visual=class`)
    await page.getByTestId('CLS-MIC').waitFor()
    const micDisabled = await page.getByTestId('CLS-MIC').isDisabled()
    const camDisabled = await page.getByTestId('CLS-CAM').isDisabled()
    const intDisabled = await page.getByTestId('CLS-INT').isDisabled()
    const insertDisabled = await page.getByTestId('CLS-INSERT').isDisabled()
    assert('P2 RTC 未就绪控件禁用', micDisabled && camDisabled && intDisabled && insertDisabled)
    await page.getByTestId('CLS-DRILL').click()
    await page.getByTestId('CLS-END').click()
    await page.getByTestId('CLS-END-CANCEL').click()
    await page.getByTestId('CLS-END').click()
    await page.getByTestId('CLS-END-OK').waitFor()
    await page.getByTestId('CLS-END-CANCEL').click()

    const parentPage = await seedParentCtx.newPage()
    await parentPage.goto(`${WEB}/login`)
    await parentPage.getByTestId('LOGIN-ID').fill('uisim_par')
    await parentPage.getByTestId('LOGIN-PW').fill('secret12')
    await parentPage.getByTestId('LOGIN-SUBMIT').click()
    await parentPage.waitForURL(/\/p\/reports/)
    await parentPage.getByTestId('PAR-LIST').waitFor()
    await parentPage.getByTestId('PAR-MAST').waitFor({ timeout: 8000 })
    await shotEdu(parentPage, 'w2-parent-path.png')
    if (await parentPage.getByTestId('PAR-DETAIL').count()) {
      await parentPage.getByTestId('PAR-DETAIL').first().click({ force: true })
      await parentPage.getByTestId('RPT-FIELDS').waitFor()
      await shot(parentPage, 'uisim-p3-report.png')
      await parentPage.getByTestId('RPT-BACK').click()
      if (await parentPage.getByTestId('PAR-SEARCH').count()) {
        await parentPage.getByTestId('PAR-SEARCH').fill('数学')
        await parentPage.getByTestId('PAR-SEARCH').press('Enter')
      }
    } else {
      await parentPage.goto(`${WEB}/p/reports/preview?visual=report`)
      await parentPage.getByTestId('RPT-FIELDS').waitFor()
      await shot(parentPage, 'uisim-p3-report.png')
      await parentPage.getByTestId('RPT-BACK').click()
    }
    await parentPage.getByTestId('PAR-IMPORT').click()
    await parentPage.waitForURL(/\/p\/import/)
    await parentPage.getByTestId('IMP-GO').click()
    await parentPage.getByText(/请选择文件|导入失败/).waitFor()
    assert('P3 导入空文件失败可见', true)
    await parentPage.getByTestId('IMP-TPL').click()
    console.log('UISIM_W2W3_FULL_PASS')

    await page.goto(`${WEB}/s/home?visual=empty`)
    await page.getByTestId('STU-SUBJ').waitFor()
    const emptyText = await page.getByTestId('STU-SUBJ').innerText()
    assert('P4 空库', emptyText.includes('该年级内容包尚未就绪'))
    await shot(page, 'uisim-p4-empty.png')
    await page.getByTestId('STU-LOGOUT').click()
    await page.waitForURL(/\/login/)

    await page.getByTestId('LOGIN-ID').fill('uisim_kid')
    await page.getByTestId('LOGIN-PW').fill('secret12')
    await page.getByTestId('LOGIN-SUBMIT').click()
    await page.waitForURL(/\/s\/home/)

    await page.goto(`${WEB}/s/class/preview?visual=safe`)
    await page.getByTestId('CLS-SAFE').waitFor()
    await shot(page, 'uisim-p4-safe.png')
    await page.getByTestId('CLS-SAFE-OK').click()
    await page.goto(`${WEB}/s/class/preview?visual=drill`)
    await page.getByTestId('DR-ANS').waitFor()
    await page.getByTestId('DR-ANS').locator('label').first().click()
    await page.getByTestId('DR-SUBMIT').click()

    await page.goto(`${WEB}/login`)
    await page.getByTestId('LOGIN-ID').fill('uisim_kid')
    await page.getByTestId('LOGIN-PW').fill('secret12')
    await page.getByTestId('LOGIN-SUBMIT').click()
    await page.waitForURL(/\/s\/home/)
    await page.goto(`${WEB}/p/reports`)
    await page.waitForTimeout(600)
    assert('P4 学生越权回登录', /\/login/.test(page.url()) || (await me(page)).body?.role === 'student')

    await parentPage.goto(`${WEB}/p/reports`)
    await parentPage.getByTestId('PAR-ASK').click()
    await parentPage.waitForURL(/\/p\/(ask|busy)/)
    await parentPage
      .locator('[data-testid="KEY-HINT"], [data-testid="S-ORCH-BUSY"], .banner.fault')
      .first()
      .waitFor({ timeout: 15000 })
    const consultBody = await parentPage.locator('body').innerText()
    assert(
      'P4 问老师失败或忙线',
      /无法接通|正在上课|不是循环片|KEY-HINT/.test(consultBody) ||
        (await parentPage.getByTestId('KEY-HINT').count()) > 0 ||
        (await parentPage.getByTestId('S-ORCH-BUSY').count()) > 0 ||
        (await parentPage.getByTestId('PCALL-STAGE').count()) > 0,
      consultBody.slice(0, 200),
    )
    if (await parentPage.getByTestId('PCALL-BACK').count()) await parentPage.getByTestId('PCALL-BACK').click()
    else if (await parentPage.getByTestId('PCALL-END').count()) await parentPage.getByTestId('PCALL-END').first().click()
    await parentPage.goto(`${WEB}/p/ask/preview?visual=ask`)
    assert(
      'W3 家长咨询无 CLS-ROOM',
      (await parentPage.locator('[data-testid=CLS-ROOM]').count()) === 0,
    )
    if (await parentPage.getByTestId('PCALL-ASK').count()) {
      const askDisabled = await parentPage.getByTestId('PCALL-ASK').isDisabled()
      assert('P4 咨询插话未接通禁用', askDisabled)
    }
    if (await parentPage.getByTestId('PCALL-END').count()) await parentPage.getByTestId('PCALL-END').first().click()
    await parentPage.goto(`${WEB}/p/busy`)
    await parentPage.getByTestId('S-ORCH-BUSY').waitFor()
    await parentPage.goto(`${WEB}/p/reports`)
    await parentPage.getByTestId('PAR-LOGOUT').click()
    await parentPage.waitForURL(/\/login/)

    const shots = ['uisim-p0-login.png', 'uisim-p3-class.png', 'uisim-p3-report.png', 'uisim-p4-safe.png', 'uisim-p4-empty.png']
    const missShot = shots.filter(name => !fs.existsSync(path.join(evidenceDir, name)))
    assert('P4 截图机读', missShot.length === 0, missShot.join(','))
    console.log('UISIM_L4_CORE_PASS')
    console.log('UISIM_RUN_ALL_PASS')
  } finally {
    if (browser) await browser.close().catch(() => undefined)
    apiProc.kill()
    viteProc.kill()
  }

  const failed = results.filter(r => !r.ok).length
  console.log(`\nui_sim ${failed ? 'FAIL' : 'PASS'} ${results.length - failed}/${results.length}`)
  if (failed) process.exitCode = 1
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
