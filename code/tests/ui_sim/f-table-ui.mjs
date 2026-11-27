/**
 * 源产品四入口 + 通话配置缺口字段 + 未配 Key 引导 + 统一登录门。
 * 需要 Vite :5180 或生产 :8787 同源 cookie。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const evidenceDir = path.resolve(__dirname, '../../../all_docs/qa/evidence/ftable')
const WEB = process.env.WEB_ORIGIN || 'http://localhost:5180'

async function loginOps(page) {
  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle', timeout: 20000 })
  await page.getByTestId('LOGIN-ID').fill('ops')
  await page.getByTestId('LOGIN-PW').fill('ops123456')
  await page.getByTestId('LOGIN-SUBMIT').click()
  await page.waitForURL(url => !url.pathname.endsWith('/login'), { timeout: 15000 })
}

async function main() {
  fs.mkdirSync(evidenceDir, { recursive: true })
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  const browser = await chromium.launch({
    executablePath: fs.existsSync(edge) ? edge : undefined,
    headless: true,
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const fail = []
  try {
    await page.goto(WEB, { waitUntil: 'networkidle', timeout: 20000 })
    await page.waitForURL(/\/login/, { timeout: 8000 })
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(evidenceDir, 'f-gate.png'), fullPage: true })
    const gate = await page.locator('body').innerText()
    if (!/登录/.test(gate) || !/账号/.test(gate)) fail.push('no-unified-login')
    if (/我是学生|我是家长|ACCESS LOCK/.test(gate)) fail.push('old-role-or-token-gate')

    await page.getByTestId('LOGIN-ID').fill('ops')
    await page.getByTestId('LOGIN-PW').fill('wrong-password')
    await page.getByTestId('LOGIN-SUBMIT').click()
    await page.waitForTimeout(800)
    await page.screenshot({ path: path.join(evidenceDir, 'f-gate-bad.png'), fullPage: true })
    if (!/\/login/.test(page.url())) fail.push('bad-login-left-gate')
    const badText = await page.locator('body').innerText()
    if (!/不正确|失败/.test(badText)) fail.push('no-bad-login-error')

    await loginOps(page)
    await page.waitForTimeout(400)
    const rail = page.locator('nav.rail button')
    if ((await rail.count()) < 4) fail.push('rail<4')
    if ((await page.locator('[data-testid="NAV-ADMIN"]').count()) < 1) fail.push('no-admin-nav')
    if ((await page.locator('[data-testid="NAV-EDU"]').count()) < 1) fail.push('no-edu-nav')
    await page.screenshot({ path: path.join(evidenceDir, 'f-call.png'), fullPage: true })
    const body = await page.locator('body').innerText()
    if (!/语音|视频|知识库 URI|空闲超时/.test(body)) fail.push('cfg-fields-missing')
    await rail.nth(1).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(evidenceDir, 'f-voices.png'), fullPage: true })
    await rail.nth(2).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(evidenceDir, 'f-contacts.png'), fullPage: true })
    await rail.nth(3).click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(evidenceDir, 'f-history.png'), fullPage: true })

    await page.locator('[data-testid="NAV-EDU"]').click()
    await page.waitForURL(/\/s\/home/, { timeout: 8000 })
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(evidenceDir, 'f-edu-entry.png'), fullPage: true })
    const eduText = await page.locator('body').innerText()
    if (!/今日|诊断|上课/.test(eduText)) fail.push('edu-home-missing')
    if ((await page.locator('nav.rail button').count()) < 6) fail.push('edu-rail-incomplete')

    await page.locator('[data-testid="NAV-ADMIN"]').click()
    await page.waitForURL(/\/admin/, { timeout: 8000 })
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(evidenceDir, 'f-admin.png'), fullPage: true })
    const adminText = await page.locator('[data-testid="OPS-ADMIN"]').innerText()
    if (!/权限管理|运维/.test(adminText)) fail.push('admin-missing')

    const setupBtn = page.locator('nav.rail button').filter({ hasText: '配置' })
    if ((await setupBtn.count()) < 1) fail.push('no-setup-tab')
    else {
      await setupBtn.click()
      await page.waitForURL(/\/setup/, { timeout: 8000 })
      await page.waitForTimeout(400)
      await page.screenshot({ path: path.join(evidenceDir, 'f-setup.png'), fullPage: true })
      const setupRoot = page.locator('[data-testid="OPS-SETUP"]')
      const setupText = await setupRoot.innerText()
      if (!/VIDU_API_KEY|本页直达|上游密钥/.test(setupText)) fail.push('setup-fields-missing')
      const tabs = page.locator('[data-testid="OPS-TABS"] button')
      if ((await tabs.count()) < 5) fail.push('setup-tabs<5')
      await page.locator('[data-testid="OPS-TAB-public"]').click()
      await page.waitForTimeout(250)
      await page.screenshot({ path: path.join(evidenceDir, 'f-setup-public.png'), fullPage: true })
      if (!/PUBLIC_BASE_URL/.test(await setupRoot.innerText())) fail.push('setup-public-missing')
      await page.locator('[data-testid="OPS-TAB-openai"]').click()
      await page.waitForTimeout(250)
      if (!/OPENAI_/.test(await setupRoot.innerText())) fail.push('setup-openai-missing')
      await page.goto(WEB, { waitUntil: 'networkidle', timeout: 20000 })
      await page.waitForTimeout(400)
    }

    await page.route('**/api/bootstrap', async route => {
      const res = await route.fetch()
      const json = await res.json()
      const data = json.data || json
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { ...data, providerConfigured: false, authRequired: false, cloneEnabled: false, chatEnabled: false },
        }),
      })
    })
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    const unconf = await page.locator('body').innerText()
    await page.screenshot({ path: path.join(evidenceDir, 'f-unconfigured.png'), fullPage: true })
    if (!/VIDU_API_KEY|尚未配置/.test(unconf)) fail.push('no-key-hint')
  } finally {
    await browser.close()
  }
  console.log('F-UI', fail.length ? `FAIL ${fail.join(';')}` : 'PASS')
  if (fail.length) process.exitCode = 1
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
