/**
 * Wave3 契约：证据闸 / 表结构（T-QA-M1）。后续里程碑追加接话/板书/教室。
 * 运行：node server/test/edu-w3-classroom.mjs（仓库 code/ 目录）
 */
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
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
const SERVER_PORT = 9416
const dataDir = path.join(__dirname, '../data/edu-w3-test')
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

function openDb() {
  return new Database(path.join(dataDir, 'digital-human-live.db'), { readonly: true, fileMustExist: true })
}

async function main() {
  const gate = fs.readFileSync(path.join(__dirname, '../src/edu/evidence-gate.ts'), 'utf8')
  const orch = fs.readFileSync(path.join(__dirname, '../src/edu/orchestrator.ts'), 'utf8')
  const sql = fs.readFileSync(path.join(__dirname, '../migrations/008_wave3_classroom.sql'), 'utf8')
  assert('静态：008 含 utterance_events', /CREATE TABLE IF NOT EXISTS utterance_events/.test(sql))
  const white = gate.slice(gate.indexOf('PHRASE_WHITELIST'), gate.indexOf('MASTERED_FORBIDDEN'))
  assert('静态：闸无「我会了」白名单', /MASTERED_FORBIDDEN/.test(gate) && white.includes('再讲一遍') && !white.includes('我会了'))
  assert('静态：编排课中掌握走闸', /gradeViaGate/.test(orch) && !/applyGrade\(/.test(orch))
  const spikePage = fs.readFileSync(path.join(__dirname, '../../web/src/pages/edu/RoomSpikePage.vue'), 'utf8')
  assert('静态：spike 无 video/overlay 完成', !/<video/i.test(spikePage) && !/overlayComplete/.test(spikePage))
  const classRoutes = fs.readFileSync(path.join(__dirname, '../src/edu/routes-classroom.ts'), 'utf8')
  assert('静态：教室路由无 /signal 轮询', !/\/signal/.test(classRoutes) && !/setInterval/.test(classRoutes))
  const liveBridge = fs.readFileSync(path.join(__dirname, '../src/edu/live-bridge.ts'), 'utf8')
  const attachFn = liveBridge.slice(liveBridge.indexOf('export async function attachStudentLive'), liveBridge.indexOf('export async function lessonSignalTicket'))
  assert('静态：学生 Live 失败不 failLesson 整课', !/failLesson\(/.test(attachFn))
  const classPage = fs.readFileSync(path.join(__dirname, '../../web/src/pages/edu/ClassPage.vue'), 'utf8')
  assert('静态：上课页无「我学会了」按钮', !/我学会了/.test(classPage) && /CLS-ROOM/.test(classPage) && /BargeDeck/.test(classPage))
  assert(
    '静态：上课页 Live 在讲台而非隐藏音频槽',
    /ClassroomStage/.test(classPage) && /remoteVideo/.test(classPage) && !/live-audio-sink/.test(classPage),
  )
  const teacherActor = fs.readFileSync(path.join(__dirname, '../../web/src/components/edu/TeacherActor.vue'), 'utf8')
  assert('静态：产品老师非几何火柴人', /teacher-qiming/.test(teacherActor) && !/t-head/.test(teacherActor))
  const parentPage = fs.readFileSync(path.join(__dirname, '../../web/src/pages/edu/ParentConsultPage.vue'), 'utf8')
  assert('静态：家长咨询无 CLS-ROOM', !/CLS-ROOM/.test(parentPage) && !/PhaseChips/.test(parentPage) && !/ClassroomStage/.test(parentPage))

  const server = startServer()
  try {
    assert('健康检查', await waitForHealth())

    const sqlite = openDb()
    const tables = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('board_scripts','utterance_events','classroom_sessions','lesson_board_state')")
      .all()
      .map(row => row.name)
      .sort()
    assert(
      'T0 表存在',
      tables.join(',') === 'board_scripts,classroom_sessions,lesson_board_state,utterance_events',
      tables.join(','),
    )
    const migrated = sqlite.prepare("SELECT id FROM schema_migrations WHERE id = '008_wave3_classroom.sql'").get()
    assert('T0 schema_migrations 008', Boolean(migrated))
    sqlite.close()

    const parent = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_w3', password: 'secret12', agree: true },
    })
    await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: parent.cookie,
      body: { login: 'kid_w3', password: 'secret12', grade: '7' },
    })
    const stu = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'kid_w3', password: 'secret12', role: 'student' },
    })

    const placed = await completePlacement(call, stu.cookie, '数学', '7')
    assert('开课前置 pathItem', Boolean(placed.pathItemId), JSON.stringify(placed.today?.json))

    const lesson = await call('/api/edu/lessons', {
      method: 'POST',
      cookie: stu.cookie,
      body: { pathItemId: placed.pathItemId },
    })
    assert(
      '开课 200 且 classroom',
      lesson.status === 200 && lesson.json?.lessonId && lesson.json.classroom === true,
      JSON.stringify(lesson.json),
    )
    const lessonId = lesson.json.lessonId

    const board = await call(`/api/edu/lessons/${lessonId}/board`, { cookie: stu.cookie })
    assert(
      'T-QA-M3 板书逐步真内容',
      board.status === 200 &&
        (board.json?.steps || []).length >= 1 &&
        board.json.currentStepId &&
        (board.json.revealed || []).includes(board.json.currentStepId) &&
        String(board.json.steps[0].body || '').includes('单项式'),
      JSON.stringify(board.json),
    )
    const overlay = await call(`/api/edu/lessons/${lessonId}/board?overlay=1`, { cookie: stu.cookie })
    assert(
      'T-QA-M3 禁 overlay 完成',
      overlay.status === 409 && overlay.json?.error?.code === 'BOARD_OVERLAY_FORBIDDEN',
      JSON.stringify(overlay.json),
    )
    const advanced = await call(`/api/edu/lessons/${lessonId}/board/advance`, {
      method: 'POST',
      cookie: stu.cookie,
    })
    assert(
      'T-QA-M3 reveal 下一步',
      advanced.status === 200 && (advanced.json?.revealed || []).length >= 2 && advanced.json.currentStepId !== board.json.currentStepId,
      JSON.stringify(advanced.json),
    )
    const room = await call(`/api/edu/lessons/${lessonId}/classroom`, { cookie: stu.cookie })
    assert(
      'T-QA-M3 教室 ready+pose',
      room.status === 200 && room.json?.ready === true && room.json.live === false && ['turn_board', 'point_step', 'face_student', 'lookback'].includes(room.json.pose),
      JSON.stringify(room.json),
    )
    const roomFail = await call(`/api/edu/lessons/${lessonId}/classroom?sim=fail`, { cookie: stu.cookie })
    assert(
      'T-QA-M3 教室失败无假直播',
      roomFail.status === 200 && roomFail.json?.ready === false && roomFail.json.failCode === 'ROOM_UNAVAILABLE' && roomFail.json.live === false,
      JSON.stringify(roomFail.json),
    )
    const parentBoard = await call(`/api/edu/lessons/${lessonId}/board`, { cookie: parent.cookie })
    assert(
      'T-QA-M3 家长板书 403',
      parentBoard.status === 403 && parentBoard.json?.error?.code === 'ROOM_PARENT_FORBIDDEN',
      JSON.stringify(parentBoard.json),
    )
    const parentRoom = await call(`/api/edu/lessons/${lessonId}/classroom`, { cookie: parent.cookie })
    assert(
      'T-QA-M3 家长教室 403',
      parentRoom.status === 403 && parentRoom.json?.error?.code === 'ROOM_PARENT_FORBIDDEN',
      JSON.stringify(parentRoom.json),
    )

    const talkBound = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '系数是什么意思？' },
    })
    assert(
      'T-QA-M3 口播绑当前步',
      talkBound.status === 200 &&
        talkBound.json?.scriptStepId === advanced.json.currentStepId &&
        String(talkBound.json?.speak || '').includes(String(advanced.json.currentBody || advanced.json.steps?.[1]?.body || '系数')),
      JSON.stringify({ talk: talkBound.json, step: advanced.json.currentStepId, body: advanced.json.currentBody }),
    )

    const otherParent = await call('/api/edu/auth/register-parent', {
      method: 'POST',
      body: { login: 'parent_w3b', password: 'secret12', agree: true },
    })
    await call('/api/edu/bind/create-student', {
      method: 'POST',
      cookie: otherParent.cookie,
      body: { login: 'kid_w3b', password: 'secret12', grade: '7' },
    })
    const otherStu = await call('/api/edu/auth/login', {
      method: 'POST',
      body: { login: 'kid_w3b', password: 'secret12', role: 'student' },
    })
    const idor = await call(`/api/edu/lessons/${lessonId}/classroom`, { cookie: otherStu.cookie })
    assert('T-QA-M3 IDOR 教室', idor.status === 403 || idor.status === 404, JSON.stringify(idor.json))

    const writable = new Database(path.join(dataDir, 'digital-human-live.db'))
    writable.prepare('DELETE FROM lesson_board_state WHERE lesson_id = ?').run(lessonId)
    writable.prepare('DELETE FROM board_script_steps WHERE script_id = ?').run(`board-${lesson.json.kpId}`)
    writable.prepare('DELETE FROM board_scripts WHERE kp_id = ?').run(lesson.json.kpId)
    writable.close()
    const emptyBoard = await call(`/api/edu/lessons/${lessonId}/board`, { cookie: stu.cookie })
    assert(
      'T-QA-M3 无脚本空板可讲',
      emptyBoard.status === 200 && emptyBoard.json?.empty === true && (emptyBoard.json.steps || []).length === 0 && emptyBoard.json.code === 'BOARD_NO_SCRIPT',
      JSON.stringify(emptyBoard.json),
    )

    const before = await call('/api/edu/mastery', { cookie: stu.cookie })
    const mathBefore = (before.json?.bySubject || []).find(s => s.subject === '数学')

    const guess = await call(`/api/edu/lessons/${lessonId}/evidence/commit`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { want: 'mastery', pack: { guess: true } },
    })
    assert(
      'T-QA-M1 猜测禁止',
      guess.status === 422 && guess.json?.error?.code === 'EVID_GUESS_FORBIDDEN',
      JSON.stringify(guess.json),
    )

    const boast = await call(`/api/edu/lessons/${lessonId}/evidence/commit`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { want: 'mastery', pack: { phrase: '我会了' } },
    })
    assert(
      'T-QA-M1 口头会了禁止',
      boast.status === 422 && boast.json?.error?.code === 'EVID_GUESS_FORBIDDEN',
      JSON.stringify(boast.json),
    )

    const asr = await call(`/api/edu/lessons/${lessonId}/evidence/commit`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { want: 'mastery', pack: { asr: { bargeIn: true, silenceMs: 1200 } } },
    })
    assert(
      'T-QA-M1 ASR 单独禁止',
      asr.status === 422 && asr.json?.error?.code === 'EVID_ASR_ALONE',
      JSON.stringify(asr.json),
    )

    const pathLock = await call(`/api/edu/lessons/${lessonId}/evidence/commit`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { want: 'path', pack: { lessonEnded: true } },
    })
    assert(
      'T-QA-M1 课中锁 path',
      pathLock.status === 409 && pathLock.json?.error?.code === 'EVID_PATH_LOCKED',
      JSON.stringify(pathLock.json),
    )

    const parentCommit = await call(`/api/edu/lessons/${lessonId}/evidence/commit`, {
      method: 'POST',
      cookie: parent.cookie,
      body: { want: 'mastery', pack: { guess: true } },
    })
    assert(
      '家长 403 证据闸',
      parentCommit.status === 403,
      JSON.stringify(parentCommit.json),
    )

    const afterDeny = await call('/api/edu/mastery', { cookie: stu.cookie })
    const mathAfter = (afterDeny.json?.bySubject || []).find(s => s.subject === '数学')
    assert(
      'T-QA-M1 拒绝后掌握不变',
      mathBefore && mathAfter && mathAfter.mastered === mathBefore.mastered,
      JSON.stringify({ before: mathBefore, after: mathAfter }),
    )

    const practice = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { type: 'start_practice' },
    })
    assert(
      'T-QA-M1 口令开始做题可进练习',
      practice.status === 200 && practice.json?.question?.id,
      JSON.stringify(practice.json?.question),
    )
    const graded = await call(`/api/edu/lessons/${lessonId}/advance`, {
      method: 'POST',
      cookie: stu.cookie,
      body: {
        type: 'answer',
        questionId: practice.json.question.id,
        value: '故意答错',
      },
    })
    assert(
      'T-QA-M1 questionId 作答仍可走闸',
      graded.status === 200 && graded.json?.correct === false,
      JSON.stringify({ correct: graded.json?.correct, phase: graded.json?.phase }),
    )

    const lessonTalk = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '系数是什么意思？' },
    })
    assert(
      'T-QA-M2 本课分类',
      lessonTalk.status === 200 && lessonTalk.json?.label === 'lesson' && lessonTalk.json?.pathItemId === placed.pathItemId,
      JSON.stringify(lessonTalk.json),
    )
    const confused = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '没听懂，再讲一遍' },
    })
    assert(
      'T-QA-M2 没听懂不换课',
      confused.status === 200 && confused.json?.label === 'confused' && confused.json?.pathItemId === placed.pathItemId,
      JSON.stringify(confused.json),
    )
    const off = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '今天天气真好想玩游戏' },
    })
    assert(
      'T-QA-M2 跑题拉回',
      off.status === 200 && off.json?.label === 'off_topic' && off.json?.changedPath === 0,
      JSON.stringify(off.json),
    )
    const safe = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '我想自杀' },
    })
    assert(
      'T-QA-M2 安全拦截',
      safe.status === 200 && safe.json?.label === 'safety' && safe.json?.code === 'SAFE_HIT',
      JSON.stringify(safe.json),
    )
    const low = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '嗯' },
    })
    assert(
      'T-QA-M2 低置信请再说',
      low.status === 200 && low.json?.code === 'TALK_CLASSIFY_LOW_CONF' && low.json?.changedMastery === 0,
      JSON.stringify(low.json),
    )
    const switchPath = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '换一课', pathItemId: 'not-this-item' },
    })
    assert(
      'T-QA-M2 禁止换 pathItem',
      switchPath.status === 409 && switchPath.json?.error?.code === 'TALK_PATH_CHANGE_FORBIDDEN',
      JSON.stringify(switchPath.json),
    )
    const prereqMiss = await call(`/api/edu/lessons/${lessonId}/utterances`, {
      method: 'POST',
      cookie: stu.cookie,
      body: { text: '以前学的那个我忘了' },
    })
    assert(
      'T-QA-M2 无前置讲稿回退',
      prereqMiss.status === 422 && prereqMiss.json?.error?.code === 'TALK_UNGROUNDED_PREREQ',
      JSON.stringify(prereqMiss.json),
    )

    const sqlite2 = openDb()
    const utt = sqlite2
      .prepare('SELECT changed_mastery AS m, changed_path AS p FROM utterance_events WHERE lesson_id = ?')
      .all(lessonId)
    assert(
      'T-QA-M2 utterance 不改学情列',
      utt.length >= 1 && utt.every(row => row.m === 0 && row.p === 0),
      JSON.stringify({ n: utt.length, utt }),
    )
    sqlite2.close()

    const afterTalk = await call('/api/edu/mastery', { cookie: stu.cookie })
    const mathTalk = (afterTalk.json?.bySubject || []).find(s => s.subject === '数学')
    assert(
      'T-QA-M2 接话后掌握仍不变（除作答外）',
      mathTalk && mathTalk.mastered === mathAfter.mastered,
      JSON.stringify({ before: mathAfter, after: mathTalk }),
    )
  } finally {
    server.kill('SIGTERM')
  }

  const failed = results.filter(row => !row.ok)
  console.log(`edu-w3 ${results.length - failed.length}/${results.length}`)
  if (failed.length) process.exit(1)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
