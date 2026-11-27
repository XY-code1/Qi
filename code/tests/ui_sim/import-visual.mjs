import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const evidenceDir = path.resolve(__dirname, '../../../all_docs/qa/evidence/edu')
const WEB = 'http://localhost:5180'
const bad = path.join(__dirname, 'bad-import.csv')

async function main() {
  fs.mkdirSync(evidenceDir, { recursive: true })
  fs.writeFileSync(bad, '学科,年级,知识点,题干,答案\n数学,7,有理数,1+1,2\n', 'utf8')
  const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  const browser = await chromium.launch({
    executablePath: fs.existsSync(edge) ? edge : undefined,
    headless: true,
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  try {
    await page.goto(`${WEB}/login`)
    await page.getByTestId('LOGIN-ID').fill('dh_parent')
    await page.getByTestId('LOGIN-PW').fill('secret12')
    await page.getByTestId('LOGIN-SUBMIT').click()
    await page.waitForURL(/\/p\/(reports|bind)/, { timeout: 15000 })
    await page.goto(`${WEB}/p/import`)
    await page.getByTestId('IMP-FILE').setInputFiles(bad)
    await page.waitForTimeout(400)
    await page.getByTestId('IMP-GO').click()
    await page.waitForTimeout(1000)
    const out = path.join(evidenceDir, 'm1-import-reject.png')
    await page.screenshot({ path: out, fullPage: true })
    const text = await page.locator('body').innerText()
    console.log('IMPORT', text.includes('缺少') || text.includes('失败') ? 'reject-visible' : 'no-reject')
    console.log(text.slice(0, 300))
    if (!/失败|缺少/.test(text)) process.exitCode = 1
  } finally {
    await browser.close()
    fs.rmSync(bad, { force: true })
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
