/**
 * 端到端冒烟测试：内置一个「假 Vidu 上游」（REST + 信令 WS + OpenAI 兼容聊天），
 * 启动本服务后跑通全链路（除 RTC 媒体面外）：
 *   健康检查 → 创建会话 → 音色目录 → 音色克隆 → 信令 ticket → WS 桥（conn_init/text/hangup）
 *   → HTTP 挂断 → 上游状态同步 → 心跳 → 联系人 → 文字聊天 → 通话转写落库去重
 *
 * 运行：npm run smoke（仓库根目录）
 */
import http from 'node:http'
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** 向上查找提升安装的 tsx CLI（兼容 workspaces / 独立安装两种布局） */
function findTxCli() {
  let dir = __dirname
  for (let i = 0; i < 6; i += 1) {
    const candidate = path.join(dir, 'node_modules', 'tsx', 'dist', 'cli.mjs')
    if (fs.existsSync(candidate)) return candidate
    dir = path.dirname(dir)
  }
  throw new Error('未找到 tsx，请先在仓库根目录执行 npm install')
}
const TSX_CLI = findTxCli()

const MOCK_PORT = 9401
const SERVER_PORT = 9402
const MOCK_KEY = 'mock-vidu-key'
let MOCK_LIVE_ID = ''

const results = []
function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function assert(name, condition, detail = '') {
  record(name, Boolean(condition), detail)
  if (!condition) process.exitCode = 1
}

// ---------------- 假上游 ----------------

async function startMock() {
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', chunk => chunks.push(chunk))
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8')
      const url = req.url.split('?')[0]

      // OpenAI 兼容聊天（Bearer mock-chat-key）
      if (url.startsWith('/openai/')) {
        if ((req.headers.authorization || '') !== 'Bearer mock-chat-key') {
          res.writeHead(401, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'bad chat key' }))
          return
        }
        const payload = JSON.parse(body || '{}')
        const lastUser = [...(payload.messages || [])].reverse().find(m => m.role === 'user')
        const reply = `收到：「${lastUser?.content ?? ''}」`
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          model: payload.model || 'mock-chat',
          choices: [{ message: { role: 'assistant', content: reply } }],
          usage: { prompt_tokens: 12, completion_tokens: Math.max(1, Math.ceil(reply.length / 4)) },
        }))
        return
      }

      // Vidu Live API（Authorization: Token <key>）
      if ((req.headers.authorization || '') !== `Token ${MOCK_KEY}`) {
        res.writeHead(401, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'bad key' }))
        return
      }
      if (req.method === 'POST' && url === '/live/v1/lives') {
        MOCK_LIVE_ID = 'mock-live-' + crypto.randomUUID().slice(0, 8)
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          live: { id: MOCK_LIVE_ID, status: 'created' },
          rtc: { app_id: 'mock-app', channel_id: 'mock-channel', user_id: 'mock-user', token: 'mock-rtc-token', token_expire_at: Math.floor(Date.now() / 1000) + 3600 },
        }))
        return
      }
      if (req.method === 'GET' && url.startsWith('/live/v1/lives/')) {
        const liveId = url.split('/').pop()
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          live: {
            id: liveId,
            // 真实 Vidu 在 type=5 之后 GET 仍可能是 created；本地挂断不得被这次同步救活
            status: 'created',
            billed_seconds: 42,
            credits_cost: '4.20',
            hangup_reason: 'user_end',
            start_time: String(Math.floor(Date.now() / 1000) - 60),
            end_time: String(Math.floor(Date.now() / 1000)),
          },
        }))
        return
      }
      if (req.method === 'GET' && url === '/live/v1/voices') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          voices: [
            { voice: 'Tina', demo_audio: 'https://example.com/tina-demo.wav' },
            { voice: 'MockVoice', language: 'zh', demo_audio: 'https://example.com/mock-demo.wav' },
          ],
        }))
        return
      }
      if (req.method === 'POST' && url === '/live/v1/voices/clone') {
        const payload = JSON.parse(body || '{}')
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ voice: payload.voice, demo_audio: 'https://example.com/demo.wav' }))
        return
      }
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'not found' }))
    })
  })

  const wss = new WebSocketServer({ server })
  wss.on('connection', (ws, request) => {
    if ((request.headers.authorization || '') !== `Token ${MOCK_KEY}`) {
      ws.close(1008, 'unauthorized')
      return
    }
    ws.on('message', data => {
      let message
      try {
        message = JSON.parse(data.toString())
      } catch {
        return
      }
      if (message.type === 1) {
        ws.send(JSON.stringify({ type: 2, payload: { conn_init_ack: { success: true } } }))
      } else if (message.type === 99) {
        ws.send(JSON.stringify({ type: 98, payload: { text: `数字人收到：${message.payload?.text_msg?.content ?? ''}`, role: 'avatar' } }))
      } else if (message.type === 5) {
        ws.send(JSON.stringify({ type: 6, payload: { hangup: { hangup_reason: message.payload?.hangup?.hangup_reason || 'unknown' } } }))
        setTimeout(() => ws.close(1000, 'hangup'), 120)
      }
    })
  })

  await new Promise(resolve => server.listen(MOCK_PORT, resolve))
  return server
}

// ---------------- 测试工具 ----------------
function startServer() {
  const child = spawn(process.execPath, [
    TSX_CLI,
    path.join(__dirname, '../src/index.ts'),
  ], {
    env: {
      ...process.env,
      PORT: String(SERVER_PORT),
      VIDU_API_KEY: MOCK_KEY,
      VIDU_BASE_URL: `http://localhost:${MOCK_PORT}`,
      VIDU_WS_BASE_URL: `ws://localhost:${MOCK_PORT}`,
      OPENAI_BASE_URL: `http://localhost:${MOCK_PORT}/openai/v1`,
      OPENAI_API_KEY: 'mock-chat-key',
      OPENAI_MODEL: 'mock-chat',
      DATA_DIR: path.join(__dirname, '../data/smoke-test'),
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
      // 未启动完成
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  return false
}

async function waitUntilUnhealthy() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://localhost:${SERVER_PORT}/api/health`)
      if (!res.ok) return true
    } catch {
      return true
    }
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  return false
}

async function api(path, options = {}) {
  const res = await fetch(`http://localhost:${SERVER_PORT}${path}`, {
    method: options.method || (options.body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const envelope = await res.json().catch(() => null)
  return { status: res.status, envelope }
}

async function waitUntil(factory, timeoutMs = 4000) {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const value = await factory()
    if (value) return value
    await new Promise(resolve => setTimeout(resolve, 80))
  }
  return null
}

function waitWsMessage(ws, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMessage)
      reject(new Error('等待信令消息超时'))
    }, timeoutMs)
    const onMessage = data => {
      try {
        const message = JSON.parse(data.toString())
        if (predicate(message)) {
          clearTimeout(timer)
          ws.off('message', onMessage)
          resolve(message)
        }
      } catch {
        // 忽略非 JSON 帧
      }
    }
    ws.on('message', onMessage)
  })
}

// ---------------- 主流程 ----------------
async function main() {
  // 每轮冒烟使用全新数据目录，避免上一轮残留的活跃会话/自定义音色干扰断言
  const smokeDataDir = path.join(__dirname, '../data/smoke-test')
  fs.rmSync(smokeDataDir, { recursive: true, force: true })

  const mock = await startMock()
  let server = startServer()
  let client = null
  try {
    assert('健康检查', await waitForHealth())

    const boot = await api('/api/bootstrap')
    assert('bootstrap 配置', boot.envelope?.data?.provider === 'vidu' && boot.envelope?.data?.chatEnabled === true, JSON.stringify(boot.envelope?.data))

    // data URL 形式的头像（1x1 png）
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

    const created = await api('/api/live/sessions', {
      body: {
        callMode: 'audio',
        persona: '你是测试数字人',
        imageUri: tinyPng,
        voice: 'Tina',
        knowledgeText: '知识库内容A',
        knowledgeTitle: '测试知识库',
        enableTranscription: true,
      },
    })
    const session = created.envelope?.data
    assert('创建会话', created.status === 200 && session?.liveId?.startsWith('mock-live-') && session?.rtcToken === 'mock-rtc-token', `liveId=${session?.liveId}`)
    assert('知识库并入人设', typeof session?.persona === 'string' && session.persona.includes('【知识库内容】'))
    assert(
      '首通无 rolling 不注入',
      !String(session?.persona || '').includes('[你的长期记忆') && (session?.memoryInjectedChars || 0) === 0,
      String(session?.memoryInjectedChars),
    )

    const dup = await api('/api/live/sessions', { body: { callMode: 'audio', persona: 'x', imageUri: tinyPng } })
    assert('单活跃会话拦截', dup.status === 400, dup.envelope?.message || '')

    const voices = await api('/api/live/voices')
    const voiceIds = (voices.envelope?.data?.voices || []).map(v => v.id)
    assert('音色目录合并（官方+上游）', voiceIds.includes('Tina') && voiceIds.includes('MockVoice'), voiceIds.join(','))
    const tina = (voices.envelope?.data?.voices || []).find(v => v.id === 'Tina')
    assert('官方音色合并上游试听地址', tina?.demoAudio === 'https://example.com/tina-demo.wav', tina?.demoAudio || '')

    const clone = await api('/api/live/voices/clone', { body: { audioUrl: 'https://example.com/ref.wav', voice: 'mock_clone_1', text: '大家好' } })
    assert('音色克隆', clone.status === 200 && clone.envelope?.data?.voiceId === 'mock_clone_1', clone.envelope?.message || '')

    const cloned = await api('/api/live/voices')
    const clonedVoice = (cloned.envelope?.data?.voices || []).find(v => v.id === 'mock_clone_1')
    assert('克隆音色落库可用', clonedVoice?.state === 'active', JSON.stringify(clonedVoice))

    // 单活跃会话窗口基于 client_last_seen_at，心跳后 dup 才会被拦；上面 dup 已验证存在活跃会话被拦
    const ticket = await api(`/api/live/sessions/${session.sessionId}/signal-ticket`, { method: 'POST' })
    const wsPath = ticket.envelope?.data?.wsPath
    assert('换取信令 ticket', ticket.status === 200 && Boolean(wsPath))

    client = new WebSocket(`ws://localhost:${SERVER_PORT}${wsPath}`)
    await new Promise((resolve, reject) => {
      client.once('open', resolve)
      client.once('error', reject)
      client.once('close', (code) => reject(new Error(`连接被关闭 code=${code}`)))
    })
    assert('信令桥连接', client.readyState === WebSocket.OPEN)

    client.send(JSON.stringify({ type: 1, live_id: session.liveId, seq_id: 1, payload: { conn_init: { version: 1 } } }))
    const ack = await waitWsMessage(client, m => m?.payload?.conn_init_ack)
    assert('conn_init 经桥往返', ack?.payload?.conn_init_ack?.success === true)

    client.send(JSON.stringify({ type: 99, live_id: session.liveId, seq_id: 2, payload: { text_msg: { msg_id: 'm1', content: '你好数字人', timestamp: Date.now() } } }))
    const echo = await waitWsMessage(client, m => m?.payload?.text)
    assert('文本下发+转写回传', String(echo?.payload?.text).includes('你好数字人'), echo?.payload?.text)

    assert('会话记忆主体为音色', session.memorySubjectType === 'voice' && session.memorySubjectId === 'Tina', `${session.memorySubjectType}:${session.memorySubjectId}`)
    const persisted = await api(`/api/live/sessions/${session.sessionId}/messages`)
    const persistedItems = persisted.envelope?.data || []
    const persistedRoles = persistedItems.map(item => `${item.role}:${item.content}`)
    assert(
      '实时消息落库（用户+数字人）',
      persisted.status === 200
        && persistedItems.some(item => item.role === 'user' && String(item.content).includes('你好数字人'))
        && persistedItems.some(item => item.role === 'assistant' && String(item.content).includes('你好数字人')),
      persistedRoles.join(' | '),
    )
    const byVoice = await api('/api/live/memory/subjects/voice/Tina/sessions')
    assert(
      '按音色主体查会话',
      (byVoice.envelope?.data || []).some(item => item.sessionId === session.sessionId),
      JSON.stringify(byVoice.envelope?.data?.[0] || byVoice.envelope),
    )

    const manual = await api(`/api/live/sessions/${session.sessionId}/memory/summarize`, { method: 'POST' })
    assert('手动摘要入队', Boolean(manual.envelope?.data?.id), JSON.stringify(manual.envelope))
    const rollingAfterManual = await waitUntil(async () => {
      const res = await api('/api/live/memory/rolling?subjectType=voice&subjectId=Tina')
      return res.envelope?.data?.content ? res.envelope.data : null
    }, 4000)
    assert('手动摘要写入 rolling', Boolean(rollingAfterManual?.content), JSON.stringify(rollingAfterManual))

    await api('/api/live/memory/settings', { method: 'PUT', body: { summaryThreshold: 2 } })
    client.send(JSON.stringify({ type: 99, live_id: session.liveId, seq_id: 4, payload: { text_msg: { msg_id: 'm2', content: '我叫小测，喜欢简洁', timestamp: Date.now() } } }))
    await waitWsMessage(client, m => String(m?.payload?.text || '').includes('我叫小测'))
    client.send(JSON.stringify({ type: 99, live_id: session.liveId, seq_id: 5, payload: { text_msg: { msg_id: 'm3', content: '记住这个约定', timestamp: Date.now() } } }))
    await waitWsMessage(client, m => String(m?.payload?.text || '').includes('记住这个约定'))
    const rollingJobs = await waitUntil(async () => {
      const res = await api(`/api/live/sessions/${session.sessionId}/memory/jobs`)
      const hit = (res.envelope?.data || []).find(item => item.kind === 'rolling' && (item.status === 'done' || item.status === 'queued' || item.status === 'running'))
      return hit || null
    }, 4000)
    assert('消息数阈值触发滚动摘要', Boolean(rollingJobs), JSON.stringify(rollingJobs))

    const beforeStealth = await api(`/api/live/sessions/${session.sessionId}/messages`)
    const beforeStealthCount = (beforeStealth.envelope?.data || []).length
    const stealth = await api('/api/live/memory/settings', { method: 'PUT', body: { enabled: false } })
    assert('无痕模式开启', stealth.envelope?.data?.enabled === false, JSON.stringify(stealth.envelope?.data))
    client.send(JSON.stringify({ type: 99, live_id: session.liveId, seq_id: 3, payload: { text_msg: { msg_id: 'm-stealth', content: '这段不该落库', timestamp: Date.now() } } }))
    await waitWsMessage(client, m => String(m?.payload?.text || '').includes('这段不该落库')).catch(() => null)
    const afterStealth = await api(`/api/live/sessions/${session.sessionId}/messages`)
    const stealthHit = (afterStealth.envelope?.data || []).some(item => String(item.content).includes('这段不该落库'))
    assert('无痕模式不落库', afterStealth.envelope?.data?.length === beforeStealthCount && !stealthHit, `count=${afterStealth.envelope?.data?.length}`)
    await api('/api/live/memory/settings', { method: 'PUT', body: { enabled: true } })

    // 二次使用同一 ticket 必须被拒（服务端在连接后立即以 1003 关闭）
    const reuse = new WebSocket(`ws://localhost:${SERVER_PORT}${wsPath}`)
    const reuseCode = await new Promise(resolve => {
      reuse.once('open', () => { /* 握手先完成属预期，等紧随其后的 close */ })
      reuse.once('close', code => resolve(code))
      reuse.once('error', () => resolve('error'))
    })
    assert('ticket 一次性消费', reuseCode === 1003, `close code=${reuseCode}`)

    const hb = await api(`/api/live/sessions/${session.sessionId}/heartbeat`, { method: 'POST', body: { networkType: 'wifi' } })
    assert('心跳', hb.envelope?.data?.alive === true)

    // 先挂 type6 监听再发挂断：type6 可能在 HTTP 响应返回之前就经桥到达
    const type6Promise = waitWsMessage(client, m => m?.type === 6, 5000).catch(() => null)
    const hangup = await api(`/api/live/sessions/${session.sessionId}/hangup`, { method: 'POST', body: { reason: 'user_end' } })
    assert('HTTP 挂断+上游同步', hangup.status === 200 && hangup.envelope?.data?.status === 'ended', `status=${hangup.envelope?.data?.status}`)
    assert('计费秒数同步（billed_seconds=42）', hangup.envelope?.data?.billedSeconds === 42, String(hangup.envelope?.data?.billedSeconds))
    assert('上游仍 created 时本地已终态', hangup.envelope?.data?.hangupReason === 'user_end', String(hangup.envelope?.data?.hangupReason))

    const type6 = await type6Promise
    assert('服务端挂断 type6 回传客户端', Boolean(type6), type6 ? JSON.stringify(type6.payload) : '未收到')
    client.close()

    const listed = await api('/api/live/sessions?limit=10')
    assert('历史会话列表', (listed.envelope?.data || []).some(item => item.sessionId === session.sessionId && item.status === 'ended'))

    const hangupJob = await waitUntil(async () => {
      const res = await api(`/api/live/sessions/${session.sessionId}/memory/jobs`)
      return (res.envelope?.data || []).find(item => item.kind === 'session_end' && item.status === 'done') || null
    }, 4000)
    assert(
      '会话结束异步摘要',
      Boolean(hangupJob?.id) && hangupJob.durationMs >= 0 && hangupJob.promptTokens > 0,
      JSON.stringify(hangupJob),
    )

    // 联系人 + 文字聊天
    const contact = await api('/api/live/contacts', { body: { name: '小测', relation: '助手', userNickname: '老板', memory: '喜欢简洁回复' } })
    const contactId = contact.envelope?.data?.id
    assert('创建联系人', contact.status === 200 && Boolean(contactId), contact.envelope?.message || '')

    const createdContactSession = await api('/api/live/sessions', {
      body: {
        callMode: 'audio',
        persona: '你是测试数字人',
        imageUri: tinyPng,
        voice: 'Cindy',
        contactId,
        enableTranscription: true,
      },
    })
    const contactSession = createdContactSession.envelope?.data
    assert(
      '挂断后立即允许新会话',
      createdContactSession.status === 200,
      createdContactSession.envelope?.message || `status=${createdContactSession.status}`,
    )
    assert(
      '联系人会话记忆主体',
      createdContactSession.status === 200 && contactSession?.memorySubjectType === 'contact' && contactSession?.memorySubjectId === contactId,
      `${contactSession?.memorySubjectType}:${contactSession?.memorySubjectId}`,
    )
    await api(`/api/live/sessions/${contactSession.sessionId}/hangup`, { method: 'POST', body: { reason: 'user_end' } })
    const byContact = await api(`/api/live/memory/subjects/contact/${contactId}/sessions`)
    assert(
      '按联系人主体查会话',
      (byContact.envelope?.data || []).some(item => item.sessionId === contactSession.sessionId),
      JSON.stringify(byContact.envelope?.data?.[0] || byContact.envelope),
    )

    const preview = await api('/api/live/memory/preview?subjectType=voice&subjectId=Tina')
    assert(
      '记忆预览含 rolling',
      preview.status === 200 && preview.envelope?.data?.chars > 0,
      JSON.stringify(preview.envelope?.data),
    )

    const injected = await api('/api/live/sessions', {
      body: { callMode: 'audio', persona: '你是测试数字人', imageUri: tinyPng, voice: 'Tina' },
    })
    const injectedSession = injected.envelope?.data
    assert(
      '自动注入写入 persona',
      injected.status === 200
        && String(injectedSession?.persona || '').includes('[你的长期记忆')
        && injectedSession?.memoryInjectedChars > 0,
      `chars=${injectedSession?.memoryInjectedChars}`,
    )
    assert(
      '第二通人设含第一通关键信息',
      String(injectedSession?.persona || '').includes('我叫小测'),
      String(injectedSession?.persona || '').slice(0, 160),
    )
    await api(`/api/live/sessions/${injectedSession.sessionId}/hangup`, { method: 'POST', body: { reason: 'user_end' } })

    await api('/api/live/memory/settings', { method: 'PUT', body: { autoInject: false } })
    const skippedInject = await api('/api/live/sessions', {
      body: { callMode: 'audio', persona: '你是测试数字人', imageUri: tinyPng, voice: 'Tina' },
    })
    assert(
      '关闭自动注入不写入 persona',
      skippedInject.status === 200
        && !String(skippedInject.envelope?.data?.persona || '').includes('[你的长期记忆')
        && (skippedInject.envelope?.data?.memoryInjectedChars || 0) === 0,
      String(skippedInject.envelope?.data?.memoryInjectedChars),
    )
    await api(`/api/live/sessions/${skippedInject.envelope.data.sessionId}/hangup`, { method: 'POST', body: { reason: 'user_end' } })

    const forced = await api('/api/live/sessions', {
      body: {
        callMode: 'audio',
        persona: '你是测试数字人',
        imageUri: tinyPng,
        voice: 'Tina',
        injectMemory: true,
      },
    })
    assert(
      '手动 injectMemory 强制注入',
      forced.status === 200 && String(forced.envelope?.data?.persona || '').includes('[你的长期记忆'),
      String(forced.envelope?.data?.memoryInjectedChars),
    )
    await api(`/api/live/sessions/${forced.envelope.data.sessionId}/hangup`, { method: 'POST', body: { reason: 'user_end' } })

    await api('/api/live/memory/settings', { method: 'PUT', body: { enabled: false, autoInject: true } })
    const stealthInject = await api('/api/live/sessions', {
      body: {
        callMode: 'audio',
        persona: '你是测试数字人',
        imageUri: tinyPng,
        voice: 'Tina',
        injectMemory: true,
      },
    })
    assert(
      '无痕模式不注入',
      stealthInject.status === 200 && !String(stealthInject.envelope?.data?.persona || '').includes('[你的长期记忆'),
      String(stealthInject.envelope?.data?.memoryInjectedChars),
    )
    await api(`/api/live/sessions/${stealthInject.envelope.data.sessionId}/hangup`, { method: 'POST', body: { reason: 'user_end' } })
    await api('/api/live/memory/settings', { method: 'PUT', body: { enabled: true, autoInject: true, summaryThreshold: 20 } })

    const cards = await api('/api/live/memory/cards')
    const tinaCard = (cards.envelope?.data || []).find(item => item.subjectType === 'voice' && item.subjectId === 'Tina')
    assert('记忆卡片列表', cards.status === 200 && Boolean(tinaCard?.id), JSON.stringify(cards.envelope?.data?.[0] || cards.envelope))
    if (!tinaCard?.id) throw new Error('记忆卡片列表为空，无法继续 Step 4 断言')

    const edited = await api(`/api/live/memory/${tinaCard.id}`, { method: 'PUT', body: { content: '用户叫小测，喜欢简洁。' } })
    assert('编辑记忆卡片', edited.status === 200 && edited.envelope?.data?.content === '用户叫小测，喜欢简洁。', JSON.stringify(edited.envelope))
    const rollingEdited = await api('/api/live/memory/rolling?subjectType=voice&subjectId=Tina')
    assert('编辑后 rolling 同步', rollingEdited.envelope?.data?.content === '用户叫小测，喜欢简洁。', String(rollingEdited.envelope?.data?.content || ''))

    const recall = await api('/api/live/sessions', {
      body: { callMode: 'audio', persona: '你是测试数字人', imageUri: tinyPng, voice: 'Tina' },
    })
    assert(
      '编辑后下一通仍注入该事实',
      recall.status === 200 && String(recall.envelope?.data?.persona || '').includes('用户叫小测，喜欢简洁。'),
      String(recall.envelope?.data?.persona || '').slice(0, 160),
    )
    await api(`/api/live/sessions/${recall.envelope.data.sessionId}/hangup`, { method: 'POST', body: { reason: 'user_end' } })

    const sessionMessages = await api(`/api/live/sessions/${session.sessionId}/messages`)
    assert(
      '会话消息可按会话查看',
      sessionMessages.status === 200 && (sessionMessages.envelope?.data || []).some(item => item.role === 'user'),
      JSON.stringify(sessionMessages.envelope?.data?.[0] || sessionMessages.envelope),
    )

    const emptyEdit = await api(`/api/live/memory/${tinaCard.id}`, { method: 'PUT', body: { content: '   ' } })
    assert('空内容拒绝编辑', emptyEdit.status === 400, emptyEdit.envelope?.message || '')

    const removed = await api(`/api/live/memory/${tinaCard.id}`, { method: 'DELETE' })
    assert('删除记忆卡片', removed.status === 200 && removed.envelope?.data?.deleted === true, JSON.stringify(removed.envelope))
    const rollingGone = await api('/api/live/memory/rolling?subjectType=voice&subjectId=Tina')
    assert('删除后无 rolling', rollingGone.status === 200 && rollingGone.envelope?.data == null, JSON.stringify(rollingGone.envelope))

    const missing = await api(`/api/live/memory/${tinaCard.id}`, { method: 'PUT', body: { content: '还在吗' } })
    assert('编辑已删记忆失败', missing.status >= 400, String(missing.status))

    await api('/api/live/memory/settings', { method: 'PUT', body: { summaryThreshold: 12 } })
    const threshold = await api('/api/live/memory/settings')
    assert('管理界面阈值可改', threshold.envelope?.data?.summaryThreshold === 12, JSON.stringify(threshold.envelope?.data))
    await api('/api/live/memory/settings', { method: 'PUT', body: { summaryThreshold: 20 } })

    const chat = await api(`/api/live/contacts/${contactId}/messages`, { body: { content: '在吗' } })
    assert('文字聊天（OpenAI 兼容）', chat.status === 200 && String(chat.envelope?.data?.content || '').includes('在吗'), chat.envelope?.data?.content || chat.envelope?.message)

    const historyBody = {
      sessionId: session.sessionId,
      callMode: 'audio',
      messages: [
        { id: 'tr1', role: 'user', content: '你好' },
        { id: 'tr2', role: 'avatar', content: '你好呀' },
      ],
    }
    const append1 = await api(`/api/live/contacts/${contactId}/call-history`, { body: historyBody })
    const append2 = await api(`/api/live/contacts/${contactId}/call-history`, { body: historyBody })
    assert('通话转写落库', append1.envelope?.data?.saved === 2, JSON.stringify(append1.envelope?.data))
    assert('转写幂等去重', append2.envelope?.data?.saved === 0, JSON.stringify(append2.envelope?.data))

    const badClone = await api('/api/live/voices/clone', { body: { audioUrl: 'data:image/png;base64,xxx', voice: 'bad' } })
    assert('克隆参数校验（data: 拒绝）', badClone.status === 400, badClone.envelope?.message || '')

    const persistSessionId = session.sessionId
    server.kill()
    assert('等待进程退出', await waitUntilUnhealthy())
    server = startServer()
    assert('重启后健康检查', await waitForHealth())
    const restartedMessages = await api(`/api/live/sessions/${persistSessionId}/messages`)
    assert(
      '重启后消息仍在',
      restartedMessages.status === 200
        && (restartedMessages.envelope?.data || []).some(item => String(item.content).includes('你好数字人')),
      JSON.stringify(restartedMessages.envelope?.data?.[0] || restartedMessages.envelope),
    )
    const restartedList = await api('/api/live/sessions?limit=20')
    assert(
      '重启后会话仍在',
      (restartedList.envelope?.data || []).some(item => item.sessionId === persistSessionId),
      JSON.stringify(restartedList.envelope?.data?.[0] || restartedList.envelope),
    )
    const restartedSettings = await api('/api/live/memory/settings')
    assert(
      '重启后设置仍在',
      restartedSettings.envelope?.data?.enabled === true && restartedSettings.envelope?.data?.summaryThreshold === 20,
      JSON.stringify(restartedSettings.envelope?.data),
    )
  } finally {
    try {
      client?.close()
    } catch {
      // ignore
    }
    server.kill()
    mock.close()
  }

  const failed = results.filter(item => !item.ok)
  console.log('')
  console.log(`冒烟测试完成：${results.length - failed.length}/${results.length} 项通过`)
  if (failed.length) process.exitCode = 1
}

main().catch(error => {
  console.error('冒烟测试异常退出：', error)
  process.exit(1)
})
