/**
 * 真 Live 媒体证据：Edge + fake 本地摄像头，远端仍走 Vidu/AliRTC。
 * 需要本机 :5180 / :8787 且 VIDU_API_KEY 已配。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const evidenceDir = path.resolve(__dirname, '../../../all_docs/qa/evidence/edu')
const WEB = 'http://localhost:5180'
const API = 'http://localhost:8787'

async function login(page, role, loginName, password) {
  await page.goto(`${WEB}/login`)
  await page.getByTestId('LOGIN-ID').fill(loginName)
  await page.getByTestId('LOGIN-PW').fill(password)
  await page.getByTestId('LOGIN-SUBMIT').click()
  await page.waitForURL(role === 'student' ? /\/s\/home/ : /\/p\/(reports|bind)/, { timeout: 15000 })
}

async function waitLive(page, timeoutMs = 90000) {
  const started = Date.now()
  let last = null
  while (Date.now() - started < timeoutMs) {
    const info = await page.evaluate(() => {
      const remotes = [...document.querySelectorAll('.face video, .face canvas')].filter(
        el => !el.closest('.local-cam') && el.getAttribute('data-testid') !== 'CLS-LOCAL',
      )
      const videoW = Math.max(0, ...remotes.map(el => Number(el.videoWidth || el.width || 0)))
      const ready = Boolean(document.querySelector('[data-k="ready"]'))
      const failed =
        Boolean(document.querySelector('[data-k="fault"]')) ||
        /老师暂时无法上课|老师暂时无法接通/.test(document.body.innerText)
      return {
        ready,
        failed,
        videoW,
        remoteCount: remotes.length,
        remotes: remotes.map(el => ({
          tag: el.tagName,
          className: String(el.className || ''),
          w: el.videoWidth || el.width || 0,
          rs: el.readyState,
        })),
        caption: document.querySelector('[data-testid=CLS-CAPTION]')?.textContent || '',
        text: document.body.innerText.slice(0, 400),
      }
    })
    last = info
    if (info.videoW > 8) return info
    if (info.failed && Date.now() - started > 20000) return info
    await page.waitForTimeout(1000)
  }
  return last || { ready: false, failed: true, videoW: 0, text: await page.locator('body').innerText() }
}

async function main() {
  fs.mkdirSync(evidenceDir, { recursive: true })
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  const browser = await chromium.launch({
    executablePath: fs.existsSync(edge) ? edge : undefined,
    headless: false,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    permissions: ['camera', 'microphone'],
  })
  const page = await context.newPage()
  const logs = []
  page.on('console', msg => logs.push(`${msg.type()} ${msg.text()}`))
  page.on('response', res => {
    if (res.status() >= 400) logs.push(`http ${res.status()} ${res.url()}`)
  })
  page.on('requestfailed', req => logs.push(`fail ${req.url()} ${req.failure()?.errorText || ''}`))
  try {
    await login(page, 'student', 'dh_kid', 'secret12')
    const me = await page.evaluate(async () => {
      const res = await fetch('/api/edu/auth/me', { credentials: 'include' })
      return res.json()
    })
    const lessons = await fetch(`${API}/api/edu/lessons`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        Cookie: (await context.cookies()).map(c => `${c.name}=${c.value}`).join('; '),
      },
      body: JSON.stringify({ subject: '数学', grade: '7' }),
    })
    let lesson = await lessons.json()
    if (lessons.status === 409 && lesson?.error?.lessonId) {
      lesson = { lessonId: lesson.error.lessonId }
    }
    if (!lesson.lessonId) throw new Error(`open lesson failed ${lessons.status} ${JSON.stringify(lesson)}`)
    const cookie = (await context.cookies()).map(c => `${c.name}=${c.value}`).join('; ')
    const liveRes = await fetch(`${API}/api/edu/lessons/${lesson.lessonId}/live`, {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: '{}',
    })
    const liveJson = await liveRes.json()
    console.log(
      'ATTACH',
      liveRes.status,
      liveJson?.live?.status,
      liveJson?.live?.rtcAppId ? 'rtc=yes' : 'rtc=no',
      liveJson?.error || '',
    )
    const ticketRes = await fetch(`${API}/api/edu/lessons/${lesson.lessonId}/signal-ticket`, {
      method: 'POST',
      headers: { Cookie: cookie },
    })
    const ticketJson = await ticketRes.json()
    console.log(
      'TICKET',
      ticketRes.status,
      ticketJson?.wsPath ? 'wsPath=yes' : 'wsPath=no',
      ticketJson?.error || '',
    )
    await page.goto(`${WEB}/s/class/${lesson.lessonId}`)
    const stu = await waitLive(page)
    await page.screenshot({ path: path.join(evidenceDir, 'dh-stu-live.png'), fullPage: true })
    console.log('STUDENT', JSON.stringify({ ready: stu.ready, videoW: stu.videoW, failed: stu.failed, remotes: stu.remotes }))
    if (stu.videoW > 8) {
      const intBtn = page.getByTestId('CLS-INT')
      if (await intBtn.isEnabled()) {
        await intBtn.click()
        await page.waitForTimeout(800)
      }
      await page.screenshot({ path: path.join(evidenceDir, 'dh-stu-interrupt.png'), fullPage: true })
    } else {
      console.log('student_fail_text', stu.text.slice(0, 300))
      console.log('caption', stu.caption)
      console.log('resources', stu.resources)
      console.log('console_tail', logs.slice(-20).join('\n'))
      process.exitCode = 1
    }

    const parentCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      permissions: ['camera', 'microphone'],
    })
    const parentPage = await parentCtx.newPage()
    await login(parentPage, 'parent', 'dh_parent', 'secret12')
    const busy = await parentPage.evaluate(async () => {
      const res = await fetch('/api/edu/consult', { method: 'POST', credentials: 'include' })
      return { status: res.status, body: await res.json().catch(() => null) }
    })
    console.log('PARENT_WHILE_CHILD', busy.status, busy.body?.error?.code)
    if (busy.status !== 409) process.exitCode = 1

    if (stu.videoW > 8 || stu.ready) {
      await page.getByTestId('CLS-END').click()
      if (await page.getByTestId('CLS-END-OK').count()) await page.getByTestId('CLS-END-OK').click()
      await page.waitForTimeout(1500)
    }

    const consult = await parentPage.evaluate(async () => {
      const res = await fetch('/api/edu/consult', { method: 'POST', credentials: 'include' })
      return { status: res.status, body: await res.json().catch(() => null) }
    })
    const consultId = consult.body?.consultId || consult.body?.error?.consultId
    console.log('CONSULT', consult.status, consultId, consult.body?.error?.code)
    if (consultId && consult.status === 200) {
      await parentPage.goto(`${WEB}/p/ask/${consultId}`)
      const par = await waitLive(parentPage)
      await parentPage.screenshot({ path: path.join(evidenceDir, 'dh-par-consult.png'), fullPage: true })
      console.log('PARENT', JSON.stringify({ ready: par.ready, videoW: par.videoW, failed: par.failed, remotes: par.remotes }))
      if (!(par.videoW > 8)) process.exitCode = 1
      await parentPage.evaluate(async id => {
        await fetch(`/api/edu/consult/${id}/hangup`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      }, consultId)
    } else {
      process.exitCode = 1
    }
    await parentCtx.close()
  } finally {
    await browser.close()
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
