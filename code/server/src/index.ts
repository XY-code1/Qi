import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import http from 'node:http'
import { WebSocketServer } from 'ws'
import { loadConfig, setupDirectory } from './config'
import { getDb } from './db'
import { requestUser, requireAuth } from './auth'
import { buildEduRouter, isEduPublicPath } from './edu/routes'
import { requireEduAuth } from './edu/session'
import { LiveService } from './live-service'
import { ContactService } from './contact-service'
import { MemoryService } from './memory/service'
import { MemoryWorker } from './memory/worker'
import { SignalTicketStore } from './ticket-store'
import { SignalBridge } from './signal-bridge'
import { SessionCleanup } from './cleanup'
import { buildRoutes } from './routes'

const here = path.dirname(fileURLToPath(import.meta.url))

function main() {
  const config = loadConfig()
  const db = getDb()

  const tickets = new SignalTicketStore(db)
  const memoryService = new MemoryService(db)
  const liveService = new LiveService(db, tickets, memoryService)
  const contactService = new ContactService(db)
  const memoryWorker = new MemoryWorker(memoryService)
  memoryService.bindWorker(() => memoryWorker.kick())
  memoryWorker.start()
  const bridge = new SignalBridge(
    new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 }),
    liveService,
    memoryService,
  )

  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '4mb' }))

  // 上传目录必须公网可读（音色克隆参考音频要被上游拉取），因此不做口令校验
  app.use('/uploads', express.static(config.uploadsDir, { fallthrough: false, maxAge: '1h' }))

  const router = buildRoutes(liveService, contactService, bridge, memoryService)
  app.use((req, _res, next) => {
    ;(req as any).userId = requestUser(req)
    next()
  })
  app.use('/api', (req: any, res, next) => {
    if (req.path === '/health' || req.path === '/bootstrap') return next()
    if (isEduPublicPath(req.path)) return next()
    if (req.path.startsWith('/edu/')) return requireEduAuth(db)(req, res, next)
    return requireAuth(db)(req, res, next)
  })
  app.use(buildEduRouter(db, liveService))
  app.use(router)

  // 生产模式：托管 web/dist 单页应用
  const webDist = path.resolve(here, '../../web/dist')
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist, { maxAge: '1h', index: false }))
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next()
      res.setHeader('Cache-Control', 'no-store')
      res.sendFile(path.join(webDist, 'index.html'))
    })
  }

  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err?.type === 'entity.too.large' || err?.status === 413 || err?.name === 'PayloadTooLargeError') {
      if (!res.headersSent) {
        res.status(413).json({ error: { code: 'ORCH_TOOL_FAIL', message: '请求体过大' } })
      }
      return
    }
    next(err)
  })

  const server = http.createServer(app)
  server.on('upgrade', (request, socket, head) => {
    if (SignalBridge.matchesPath(request.url)) {
      bridge.handleUpgrade(request, socket, head)
    } else {
      socket.destroy()
    }
  })

  const cleanup = new SessionCleanup(db, liveService, memoryService)
  cleanup.start()

  server.listen(config.port, () => {
    const origin = `http://localhost:${config.port}`
    const items = setupDirectory(config, origin)
    console.log('')
    console.log('  Aether Link · 实时数字人对话')
    console.log(`  ├─ 服务地址     ${origin}`)
    console.log(`  ├─ 配置台       ${origin}/setup`)
    console.log(`  ├─ 统一登录     ${origin}/login  （默认运维账号 ops）`)
    console.log(`  ├─ 权限管理     ${origin}/admin`)
    console.log(`  ├─ 上游 Provider ${config.upstream.name === 'vidu' ? 'Vidu S1 Live API' : '自定义'}（${config.upstream.baseUrl || '未配置 baseUrl'}）`)
    for (const item of items) {
      console.log(`  ├─ ${item.label.padEnd(10, ' ')}${item.hint}  → ${item.href}`)
    }
    console.log(`  └─ 数据目录     ${config.dataDir}`)
    console.log('')
  })
}

main()
