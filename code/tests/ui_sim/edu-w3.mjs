/**
 * Wave3 教室视觉夹具：CLS-ROOM / 接话 / 练习叠教室 / 空板 / 失败无 LIVE / 家长无教室。
 */
import { shotEdu } from './edu-w2.mjs'

export async function runWave3Visual({ page, parentPage, web, assert }) {
  await page.goto(`${web}/s/class/preview?visual=class`)
  await page.getByTestId('CLS-ROOM').waitFor()
  await page.getByTestId('CLS-TEACHER').waitFor()
  const classText = await page.locator('body').innerText()
  assert(
    'W3 教室进画无 LIVE 完成态',
    /教室就绪/.test(classText) && /scriptStep/.test(classText) && !/\bLIVE\b/.test(classText),
    classText.slice(0, 160),
  )
  const teacherHtml = await page.getByTestId('CLS-TEACHER').innerHTML()
  assert(
    'W3 讲台老师为真人像而非几何火柴人',
    /teacher-still|teacher-qiming/.test(teacherHtml) && !/t-head/.test(teacherHtml),
    teacherHtml.slice(0, 160),
  )
  assert('W3 无第二张脸切换器', !/CLS-AGENT/.test(await page.content()) && !/Agent 切换器/.test(classText))
  await shotEdu(page, 'w3-class.png')

  await page.goto(`${web}/s/class/preview?visual=lookback`)
  await page.getByTestId('CLS-TEACHER').waitFor()
  await shotEdu(page, 'w3-lookback.png')

  await page.goto(`${web}/s/class/preview?visual=talk`)
  await page.getByTestId('CLS-TALK-FLAG').waitFor()
  await page.getByTestId('CLS-ROOM').waitFor()
  const talk = await page.getByTestId('CLS-TALK-FLAG').innerText()
  assert('W3 前置短答不换课', /pathItem 仍是/.test(talk) && /不改掌握/.test(talk), talk)
  await shotEdu(page, 'w3-talk.png')

  await page.goto(`${web}/s/class/preview?visual=drill`)
  await page.getByTestId('CLS-ROOM').waitFor()
  await page.getByTestId('DR-ANS').waitFor()
  const drill = await page.locator('body').innerText()
  assert('W3 练习叠教室且题来题库', /questionId/.test(drill) && /CLS-ROOM|板上/.test(drill), drill.slice(0, 120))
  await shotEdu(page, 'w3-drill.png')

  await page.goto(`${web}/s/class/preview?visual=empty`)
  await page.getByTestId('CLS-BOARD-EMPTY').waitFor()
  const empty = await page.getByTestId('CLS-BOARD-EMPTY').innerText()
  assert('W3 空板不假装已写', /未就绪/.test(empty) && !/scriptStep 1/.test(empty), empty)
  await shotEdu(page, 'w3-empty.png')

  await page.goto(`${web}/s/class/preview?visual=fail`)
  await page.getByTestId('CLS-ROOM-FAIL').waitFor()
  const fail = await page.locator('body').innerText()
  assert(
    'W3 失败无绿点 LIVE',
    /ROOM_UNAVAILABLE/.test(fail) && /未就绪/.test(fail) && !/\bLIVE\b/.test(fail) && /不是循环片/.test(fail),
    fail.slice(0, 160),
  )
  await shotEdu(page, 'w3-fail.png')

  if (parentPage) {
    await parentPage.goto(`${web}/p/ask/preview?visual=ask`)
    const nRoom = await parentPage.locator('[data-testid=CLS-ROOM]').count()
    assert('W3 家长咨询无 CLS-ROOM', nRoom === 0)
  }
}
