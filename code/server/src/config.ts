import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** 加载 .env（不覆盖已存在的环境变量），零依赖实现 */
export function loadDotEnv(explicitPath?: string) {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const candidates = explicitPath
    ? [explicitPath]
    : [
        path.resolve(process.cwd(), '.env'),
        path.resolve(here, '../../../.env'),
        path.resolve(here, '../../.env'),
      ]
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue
    const text = fs.readFileSync(file, 'utf8')
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eq = line.indexOf('=')
      if (eq <= 0) continue
      const key = line.slice(0, eq).trim()
      let value = line.slice(eq + 1).trim()
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1)
      }
      if (!(key in process.env)) process.env[key] = value
    }
    return file
  }
  return null
}

export interface UpstreamConfig {
  /** 供应商标识：vidu（官方）/ custom（自定义兼容端点） */
  name: 'vidu' | 'custom'
  /** REST 基地址，如 https://api.vidu.cn */
  baseUrl: string
  /** 信令 WebSocket 基地址，如 wss://api.vidu.cn */
  wsBaseUrl: string
  apiKey: string
  /** 鉴权头名，最终发送 `${authHeader}: ${authPrefix}${apiKey}` */
  authHeader: string
  authPrefix: string
}

function trimTrailingSlash(value: string) {
  let result = (value || '').trim()
  while (result.endsWith('/')) result = result.slice(0, -1)
  return result
}

function httpToWs(url: string, fallback: string) {
  if (!url) return fallback
  if (url.startsWith('https://')) return 'wss://' + url.slice('https://'.length)
  if (url.startsWith('http://')) return 'ws://' + url.slice('http://'.length)
  return fallback
}

export interface AppConfig {
  port: number
  dataDir: string
  uploadsDir: string
  dbFile: string
  accessToken: string
  publicBaseUrl: string
  upstream: UpstreamConfig
  chat: { baseUrl: string; apiKey: string; model: string }
}

let cached: AppConfig | null = null

export function loadConfig(): AppConfig {
  if (cached) return cached
  loadDotEnv()
  const dataDir = path.resolve(process.env.DATA_DIR?.trim() || './data')
  const uploadsDir = path.join(dataDir, 'uploads')
  applyOpsEnv(dataDir)

  const providerName = (process.env.LIVE_PROVIDER || 'vidu').trim().toLowerCase() === 'custom'
    ? 'custom' as const
    : 'vidu' as const

  let upstream: UpstreamConfig
  if (providerName === 'custom') {
    upstream = {
      name: 'custom',
      baseUrl: trimTrailingSlash(process.env.CUSTOM_LIVE_BASE_URL || ''),
      wsBaseUrl: trimTrailingSlash(process.env.CUSTOM_LIVE_WS_BASE_URL || ''),
      apiKey: (process.env.CUSTOM_LIVE_API_KEY || '').trim(),
      authHeader: (process.env.CUSTOM_LIVE_AUTH_HEADER || 'Authorization').trim(),
      authPrefix: process.env.CUSTOM_LIVE_AUTH_PREFIX != null ? process.env.CUSTOM_LIVE_AUTH_PREFIX : 'Token ',
    }
  } else {
    const baseUrl = trimTrailingSlash(process.env.VIDU_BASE_URL || '') || 'https://api.vidu.cn'
    upstream = {
      name: 'vidu',
      baseUrl,
      wsBaseUrl: trimTrailingSlash(process.env.VIDU_WS_BASE_URL || '') || httpToWs(baseUrl, 'wss://api.vidu.cn'),
      apiKey: (process.env.VIDU_API_KEY || '').trim(),
      authHeader: 'Authorization',
      authPrefix: 'Token ',
    }
  }

  cached = {
    port: Number.parseInt(process.env.PORT || '8787', 10) || 8787,
    dataDir,
    uploadsDir,
    dbFile: path.join(dataDir, 'digital-human-live.db'),
    accessToken: (process.env.ACCESS_TOKEN || '').trim(),
    publicBaseUrl: trimTrailingSlash(process.env.PUBLIC_BASE_URL || ''),
    upstream,
    chat: {
      baseUrl: trimTrailingSlash(process.env.OPENAI_BASE_URL || ''),
      apiKey: (process.env.OPENAI_API_KEY || '').trim(),
      model: (process.env.OPENAI_MODEL || '').trim(),
    },
  }
  return cached
}

export function invalidateConfig() {
  cached = null
}

function opsEnvPath(dataDir: string) {
  return path.join(dataDir, 'ops.env')
}

function applyEnvFile(file: string, override: boolean) {
  if (!fs.existsSync(file)) return
  const text = fs.readFileSync(file, 'utf8')
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (override || !(key in process.env) || process.env[key] === '') process.env[key] = value
  }
}

function applyOpsEnv(dataDir: string) {
  applyEnvFile(opsEnvPath(dataDir), true)
}

const OPS_KEYS = [
  'VIDU_API_KEY',
  'ACCESS_TOKEN',
  'PUBLIC_BASE_URL',
  'OPENAI_BASE_URL',
  'OPENAI_API_KEY',
  'OPENAI_MODEL',
] as const

export type OpsSetupPatch = Partial<Record<(typeof OPS_KEYS)[number], string>>

/** 写入 data/ops.env（覆盖对应键）并热更新 process.env。不回读密钥。 */
export function saveOpsSetup(patch: OpsSetupPatch) {
  const cfg = loadConfig()
  const file = opsEnvPath(cfg.dataDir)
  const current: Record<string, string> = {}
  if (fs.existsSync(file)) {
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim()
      if (!line || line.startsWith('#') || !line.includes('=')) continue
      const eq = line.indexOf('=')
      current[line.slice(0, eq).trim()] = line.slice(eq + 1)
    }
  }
  const keys = Object.keys(patch) as Array<keyof OpsSetupPatch>
  if (!keys.length) return cfg
  for (const key of keys) {
    if (patch[key] === undefined) continue
    const value = String(patch[key] ?? '').trim()
    current[key] = value
    process.env[key] = value
  }
  const body =
    '# Aether Link 前端配置台写入。密钥勿提交版本库。\n' +
    Object.entries(current)
      .map(([k, v]) => `${k}=${v}`)
      .join('\n') +
    '\n'
  fs.mkdirSync(cfg.dataDir, { recursive: true })
  fs.writeFileSync(file, body, 'utf8')
  invalidateConfig()
  return loadConfig()
}

export type SetupItem = {
  id: string
  label: string
  ready: boolean
  href: string
  hint: string
}

export function setupDirectory(cfg: AppConfig, origin: string): SetupItem[] {
  const chatReady = Boolean(cfg.chat.baseUrl && cfg.chat.apiKey)
  const base = origin.replace(/\/$/, '')
  return [
    {
      id: 'vidu',
      label: '上游密钥',
      ready: Boolean(cfg.upstream.apiKey),
      href: `${base}/setup?tab=vidu`,
      hint: cfg.upstream.apiKey ? '已配置' : '未配置（创建通话会失败）',
    },
    {
      id: 'token',
      label: '访问口令',
      ready: Boolean(cfg.accessToken),
      href: `${base}/setup?tab=token`,
      hint: cfg.accessToken ? '已开启' : '未开启（完全开放）',
    },
    {
      id: 'public',
      label: '音色克隆',
      ready: Boolean(cfg.publicBaseUrl),
      href: `${base}/setup?tab=public`,
      hint: cfg.publicBaseUrl ? `已开启（${cfg.publicBaseUrl}）` : '未开启（需配置 PUBLIC_BASE_URL）',
    },
    {
      id: 'openai',
      label: '文字聊天',
      ready: chatReady,
      href: `${base}/setup?tab=openai`,
      hint: chatReady ? `已开启（${cfg.chat.baseUrl}）` : '未开启（需配置 OPENAI_*）',
    },
    {
      id: 'memory',
      label: '长期记忆',
      ready: chatReady,
      href: `${base}/setup?tab=memory`,
      hint: chatReady ? '落库已启用；摘要可用' : '落库已启用；摘要待配置 OPENAI_*',
    },
  ]
}

/** 上游供应商的中文名（用于错误提示） */
export function upstreamLabel(cfg: UpstreamConfig) {
  return cfg.name === 'vidu' ? 'Vidu' : '上游服务'
}
