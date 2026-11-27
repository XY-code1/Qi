/**
 * Wave2 T-QA-M5：今日/诊断/周/错题/家长掌握条截图与文案。
 * 由 run_all 调用；也可单独 node tests/ui_sim/edu-w2.mjs（仍走完整浏览器）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const evidenceEdu = path.resolve(__dirname, '../../../all_docs/qa/evidence/edu')

export async function shotEdu(page, name) {
  fs.mkdirSync(evidenceEdu, { recursive: true })
  await page.screenshot({ path: path.join(evidenceEdu, name), fullPage: true })
}

export async function runWave2Visual({ page, parentPage, web, assert }) {
  await page.goto(`${web}/s/home`)
  const home = await page.locator('body').innerText()
  assert(
    'T-QA-M5 今日含知识点名',
    /今日任务/.test(home) && /pathItem/.test(home) && /开始上课/.test(home),
    home.slice(0, 160),
  )
  await shotEdu(page, 'w2-today.png')

  await page.goto(`${web}/s/week`)
  await page.getByTestId('WEEK-GRID').waitFor({ timeout: 8000 })
  assert('T-QA-M5 周计划只读', (await page.locator('body').innerText()).includes('不能拖改'))
  await shotEdu(page, 'w2-week.png')

  await page.goto(`${web}/s/wrong`)
  await page.locator('h1.page').waitFor()
  const wrongText = await page.locator('body').innerText()
  assert(
    'T-QA-M5 错题无 AI 变式',
    /错题本/.test(wrongText) && (/还没有错题/.test(wrongText) || /重练/.test(wrongText)),
    wrongText.slice(0, 120),
  )
  await shotEdu(page, 'w2-wrong.png')

  await page.goto(`${web}/s/diag?visual=empty`)
  await page.getByTestId('DIAG-EMPTY').waitFor()
  assert('T-QA-M5 诊断空态', (await page.getByTestId('DIAG-EMPTY').innerText()).includes('未就绪'))
  await shotEdu(page, 'w2-diag-empty.png')

  if (parentPage) {
    await parentPage.goto(`${web}/p/reports`)
    await parentPage.getByTestId('PAR-MAST').waitFor({ timeout: 8000 })
    const mast = await parentPage.getByTestId('PAR-MAST').innerText()
    assert('T-QA-M5 家长 n/总', /\/\s*\d+/.test(mast) && !/80%/.test(mast), mast.slice(0, 80))
    await shotEdu(parentPage, 'w2-parent-path.png')
  }
}
