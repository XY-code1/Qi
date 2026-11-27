import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { api, wsUrl } from '../api/client'
import type {
  LiveCallMode,
  LiveCreateSessionInput,
  LiveRtcInfo,
  LiveSession,
  LiveSignalTicket,
  LiveTranscriptItem,
  LiveVoiceCatalog,
  LiveVoiceOption,
  MemoryPreview,
  MemorySettings,
} from '../types'

type LiveState =
  | 'idle'
  | 'creating'
  | 'connecting_signal'
  | 'joining_rtc'
  | 'waiting_ready'
  | 'ready'
  | 'ending'
  | 'ended'
  | 'failed'

export interface LiveSessionTransport {
  signalTicket: (sessionId: string) => Promise<LiveSignalTicket>
  heartbeat: (sessionId: string, networkType: string) => Promise<unknown>
  hangup: (sessionId: string, reason: string) => Promise<LiveSession | void>
}

export interface UseLiveSessionOptions {
  onCallStarted?: (session: LiveSession) => void
  onCallEnded?: (payload: { session: LiveSession | null; transcripts: LiveTranscriptItem[]; durationSeconds: number }) => void
  transport?: LiveSessionTransport
}

interface RtcJoinResult {
  localCameraReady: boolean
}

interface RuntimeRtcAdapter {
  join(rtc: LiveRtcInfo, callMode: LiveCallMode, remoteVideo?: HTMLVideoElement | null, localVideo?: HTMLVideoElement | null): Promise<RtcJoinResult>
  leave(): Promise<void>
  setMicEnabled(enabled: boolean): Promise<void>
  setCameraEnabled(enabled: boolean): Promise<void>
}

const CAMERA_BUSY_HINT =
  '本机摄像头无法打开：正被直播、会议或其它程序占用（Windows 下同一摄像头通常只能被一个程序使用）。数字人画面在云端，不依赖你的摄像头。'

const DEFAULT_ALIRTC_SDK_URL = 'https://g.alicdn.com/apsara-media-box/imp-web-rtc/7.1.9/aliyun-rtc-sdk.js'
const DEFAULT_ALIRTC_GSLB = ['https://rgslb.rtc.aliyuncs.com']
const HEARTBEAT_INTERVAL_MS = 25_000
const MAX_SIGNAL_RETRIES = 3

function safeId(prefix: string) {
  if ('randomUUID' in crypto) return `${prefix}_${crypto.randomUUID()}`
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}`
}

function rtcFromSession(session: LiveSession): LiveRtcInfo {
  const rtc: LiveRtcInfo = { ...(session.rtc || {}) }
  if (session.rtcAppId) {
    rtc.appId = session.rtcAppId
    rtc.app_id ??= session.rtcAppId
  }
  if (session.rtcChannelId) {
    rtc.channelId = session.rtcChannelId
    rtc.channel_id ??= session.rtcChannelId
  }
  if (session.rtcUserId) {
    rtc.userId = session.rtcUserId
    rtc.user_id ??= session.rtcUserId
  }
  if (session.rtcToken) rtc.token = session.rtcToken
  if (session.rtcTokenExpireAt) rtc.tokenExpireAt = session.rtcTokenExpireAt
  return rtc
}

function normalizeRtcTimestamp(value?: number | string) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return Math.floor(parsed / 1000)
  }
  return Math.floor(Date.now() / 1000) + 24 * 60 * 60
}

function decodeRtcTokenPayload(token?: string) {
  if (!token) return null
  try {
    const normalized = token.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')
    const raw = atob(padded)
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return null
  }
}

function textOf(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function normalizeGslb(value: unknown) {
  if (Array.isArray(value)) {
    const urls = value.map(item => textOf(item)).filter(Boolean) as string[]
    if (urls.length) return urls
  }
  const url = textOf(value)
  return url ? [url] : DEFAULT_ALIRTC_GSLB
}

function buildLegacyAliRtcAuthInfo(rtc: LiveRtcInfo) {
  const token = textOf(rtc.token)
  const decoded = decodeRtcTokenPayload(token)
  const appId = textOf(rtc.app_id || rtc.appId || decoded?.appid || decoded?.appId)
  const channelId = textOf(rtc.channel_id || rtc.channelId || decoded?.channelid || decoded?.channelId)
  const userId = textOf(rtc.user_id || rtc.userId || decoded?.userid || decoded?.userId)
  const nonce = textOf(rtc.nonce || decoded?.nonce)
  const tokenForAuthInfo = textOf(decoded?.token) || token
  const gslb = normalizeGslb(rtc.gslb || decoded?.gslb)
  const timestamp = normalizeRtcTimestamp(
    rtc.timestamp
      || rtc.tokenExpireAt
      || rtc.token_expire_at
      || (typeof decoded?.timestamp === 'number' || typeof decoded?.timestamp === 'string' ? decoded.timestamp : undefined),
  )
  return { appid: appId, channel: channelId, userid: userId, nonce, token: tokenForAuthInfo, timestamp, gslb }
}

function isLocalDebugHost() {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname
  if (['localhost', '127.0.0.1', '::1'].includes(host)) return true
  if (/^10\./.test(host)) return true
  if (/^192\.168\./.test(host)) return true
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return true
  return false
}

function errorBlob(error: any) {
  const raw = [error?.message, error?.msg, error?.errorMsg, error?.reason, error?.error, error?.name]
    .filter(Boolean)
    .join(' ')
  return `${raw} ${error?.code ?? ''}`.toLowerCase()
}

function isLocalCameraUnavailable(error: any) {
  const blob = errorBlob(error)
  if (/video device not readable|camera is in use|could not start video source|failed to allocate videosource|摄像头/.test(blob)) {
    return true
  }
  return /notreadableerror|deviceinuse|notfounderror|overconstrainederror/.test(blob) && /video|camera/.test(blob)
}

function describeRtcError(error: any, fallback = '实时音视频调用失败') {
  if (isLocalCameraUnavailable(error)) return CAMERA_BUSY_HINT
  const raw = error?.message || error?.msg || error?.errorMsg || error?.reason || error?.error
  const code = error?.code ?? error?.errCode ?? error?.error_code
  const parts = [raw || fallback]
  if (code !== undefined && code !== null && code !== '') parts.push(`code=${code}`)
  return parts.join(' ')
}

async function loadAliRtcSdk() {
  const sdkUrl = (import.meta.env.VITE_ALIRTC_SDK_URL as string | undefined)?.trim() || DEFAULT_ALIRTC_SDK_URL
  const win = window as any
  if (win.AliRtcEngine || win.AliRTC || win.AliRtc) return
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-alirtc-sdk="true"]')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('AliRTC SDK 加载失败：检查网络或设置 VITE_ALIRTC_SDK_URL')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = sdkUrl
    script.async = true
    script.dataset.alirtcSdk = 'true'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('AliRTC SDK 加载失败：检查网络或设置 VITE_ALIRTC_SDK_URL'))
    document.head.appendChild(script)
  })
}

async function ensureAliRtcSupport(client: any, callMode: LiveCallMode) {
  const supportOptions = { isDebug: isLocalDebugHost(), isReceiveOnly: false, customPlay: false }
  if (typeof client.setAudioOnlyMode === 'function') {
    await client.setAudioOnlyMode(callMode === 'audio')
  }
  const supportChecker = typeof client.isSupport === 'function'
    ? client.isSupport.bind(client)
    : typeof client.isSupported === 'function'
      ? client.isSupported.bind(client)
      : null
  if (!supportChecker) return
  const result = await supportChecker(supportOptions)
  if (result && (result.support === false || result.isSupported === false)) {
    throw new Error(result.message || '当前浏览器不支持阿里云 RTC Web SDK，请更换浏览器或改用 HTTPS 环境')
  }
}

function createAliRtcAdapter(): RuntimeRtcAdapter {
  let client: any = null
  async function callRtc(methodName: string, ...args: unknown[]) {
    const activeClient = client
    const method = activeClient?.[methodName]
    if (!activeClient) throw new Error('RTC 客户端未初始化')
    if (typeof method !== 'function') throw new Error(`AliRTC SDK 缺少 ${methodName} 方法`)
    try {
      const result = await method.apply(activeClient, args)
      if (result === false) throw new Error(`${methodName} 返回失败`)
      return result
    } catch (error) {
      console.warn(`[live] AliRTC ${methodName} failed`, error)
      throw new Error(describeRtcError(error, `AliRTC ${methodName} 调用失败`))
    }
  }
  return {
    async join(rtc, callMode, remoteVideo, localVideo) {
      await loadAliRtcSdk()
      const win = window as any
      const Ctor = win.AliRtcEngine || win.AliRTC || win.AliRtc
      if (!Ctor) throw new Error('当前 AliRTC SDK 未暴露可识别的构造器')
      if (typeof Ctor.getInstance === 'function') client = Ctor.getInstance()
      else if (typeof Ctor.createClient === 'function') client = Ctor.createClient()
      else client = new Ctor()

      await ensureAliRtcSupport(client, callMode)
      if (typeof client.setChannelProfile === 'function') await client.setChannelProfile('interactive_live')
      if (typeof client.setClientRole === 'function') await client.setClientRole('interactive')
      if (typeof client.setDefaultSubscribeAllRemoteAudioStreams === 'function') {
        await client.setDefaultSubscribeAllRemoteAudioStreams(true)
      }
      if (typeof client.setDefaultSubscribeAllRemoteVideoStreams === 'function') {
        await client.setDefaultSubscribeAllRemoteVideoStreams(true)
      }
      if (typeof client.on === 'function') {
        const fitContain = (el: HTMLVideoElement) => {
          el.style.setProperty('object-fit', 'contain', 'important')
          el.style.setProperty('object-position', 'center bottom', 'important')
          const host = el.parentElement
          if (!host) return
          host.querySelectorAll('video, canvas').forEach(node => {
            const surface = node as HTMLElement
            surface.style.setProperty('object-fit', 'contain', 'important')
            surface.style.setProperty('object-position', 'center bottom', 'important')
          })
        }
        const bindRemoteVideo = (userId: string, streamType: 1 | 2 = 1) => {
          if (!userId || !remoteVideo || typeof client.setRemoteViewConfig !== 'function') return
          remoteVideo.autoplay = true
          remoteVideo.playsInline = true
          remoteVideo.muted = true
          client.setRemoteViewConfig(remoteVideo, userId, streamType)
          fitContain(remoteVideo)
          window.setTimeout(() => fitContain(remoteVideo), 80)
          void remoteVideo.play().catch(() => undefined)
        }
        client.on('remoteUserOnLineNotify', (userId: string) => {
          if (userId) bindRemoteVideo(userId, 1)
        })
        client.on('remoteUserOffLineNotify', (userId: string) => {
          if (userId && typeof client.setRemoteViewConfig === 'function') client.setRemoteViewConfig(null, userId, 1)
        })
        client.on('videoSubscribeStateChanged', (userId: string, _oldState: unknown, newState: unknown) => {
          const normalizedState = Number(newState)
          if ((normalizedState === 3 || newState === 'subscribed') && remoteVideo && typeof client.setRemoteViewConfig === 'function') {
            bindRemoteVideo(userId, 1)
          }
        })
        client.on('screenShareSubscribeStateChanged', (userId: string, _oldState: unknown, newState: unknown) => {
          const normalizedState = Number(newState)
          if ((normalizedState === 3 || newState === 'subscribed') && remoteVideo && typeof client.setRemoteViewConfig === 'function') {
            bindRemoteVideo(userId, 2)
          }
        })
      }
      const token = rtc.token
      const userId = rtc.user_id || rtc.userId
      if (!token || !userId) throw new Error('RTC 入会信息不完整')
      if (typeof client.joinChannel !== 'function') throw new Error('AliRTC SDK 缺少 joinChannel 方法')
      try {
        await client.joinChannel(token, userId)
      } catch (singleTokenError) {
        const authInfo = buildLegacyAliRtcAuthInfo(rtc)
        if (!authInfo.appid || !authInfo.channel || !authInfo.userid || !authInfo.nonce || !authInfo.token) {
          throw singleTokenError
        }
        await client.joinChannel(authInfo, userId).catch((authInfoError: any) => {
          throw new Error(describeRtcError(authInfoError, describeRtcError(singleTokenError, 'AliRTC 入会失败')))
        })
      }
      await callRtc('publishLocalAudioStream', true)
      if (callMode !== 'video') return { localCameraReady: true }
      try {
        if (localVideo) await callRtc('setLocalViewConfig', localVideo, 1)
        await callRtc('publishLocalVideoStream', true)
        return { localCameraReady: true }
      } catch (error) {
        console.warn('[live] 本地摄像头不可用，继续订阅数字人画面', error)
        return { localCameraReady: false }
      }
    },
    async leave() {
      if (!client) return
      await callRtc('leaveChannel')
      client = null
    },
    async setMicEnabled(enabled) {
      await callRtc('publishLocalAudioStream', enabled)
    },
    async setCameraEnabled(enabled) {
      await callRtc('publishLocalVideoStream', enabled)
    },
  }
}

function sleep(ms: number) {
  return new Promise(resolve => window.setTimeout(resolve, ms))
}

export function useLiveSession(options: UseLiveSessionOptions = {}) {
  const state = ref<LiveState>('idle')
  const errorText = ref('')
  const session = ref<LiveSession | null>(null)
  const wsReady = ref(false)
  const rtcReady = ref(false)
  const micEnabled = ref(true)
  const cameraEnabled = ref(true)
  const transcripts = ref<LiveTranscriptItem[]>([])
  const voiceOptions = ref<LiveVoiceOption[]>([])
  const voiceCatalogReady = ref(false)
  const signalRetry = ref(0)
  const memoryEnabled = ref(true)
  const memoryAutoInject = ref(true)
  const injectMemoryForce = ref(false)
  const memoryToast = ref('')
  let memoryToastTimer: number | null = null
  const form = reactive<LiveCreateSessionInput>({
    callMode: 'audio',
    persona: '你是一个友好的数字人，请自然地与用户实时互动。回答要自然、简洁、像真人对话。',
    imageUri: '',
    voice: 'Tina',
    knowledgeTitle: '',
    knowledgeUri: '',
    knowledgeText: '',
    enableTranscription: true,
    contactId: '',
    idleTimeoutSeconds: 300,
  })

  let ws: WebSocket | null = null
  let seq = 1
  let callGeneration = 0
  let heartbeatTimer: number | null = null
  let callStartedAt = 0
  let allowReconnect = false
  const rtc = createAliRtcAdapter()

  const canStart = computed(() => state.value === 'idle' || state.value === 'ended' || state.value === 'failed')
  const canInteract = computed(() => wsReady.value && (state.value === 'ready' || state.value === 'waiting_ready'))
  const inCall = computed(() => !['idle', 'ended', 'failed'].includes(state.value))
  const resolvedVoiceOptions = computed(() => {
    const list = voiceOptions.value.length ? voiceOptions.value : [{ id: 'Tina', name: 'Tina', language: 'zh' }]
    return list.some(option => option.id === 'Tina')
      ? list
      : [{ id: 'Tina', name: 'Tina', language: 'zh' }, ...list]
  })

  function pushTranscript(role: LiveTranscriptItem['role'], text: string) {
    transcripts.value.push({ id: safeId('tr'), role, text, at: Date.now() })
  }

  function markCallCancelled() {
    callGeneration += 1
    allowReconnect = false
    return callGeneration
  }

  async function hangupViaApi(sessionId: string, reason: string) {
    if (options.transport) return options.transport.hangup(sessionId, reason)
    return hangupSessionRequest(sessionId, reason)
  }

  function startHeartbeat(sessionId: string) {
    stopHeartbeat()
    heartbeatTimer = window.setInterval(() => {
      const networkType = (navigator as any)?.connection?.effectiveType || ''
      const run = options.transport
        ? options.transport.heartbeat(sessionId, networkType)
        : api(`/api/live/sessions/${sessionId}/heartbeat`, {
            method: 'POST',
            body: { networkType },
          })
      void run.catch(() => undefined)
    }, HEARTBEAT_INTERVAL_MS)
  }

  function stopHeartbeat() {
    if (heartbeatTimer != null) {
      window.clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
  }

  async function teardownLocalCall() {
    allowReconnect = false
    stopHeartbeat()
    closeSignal()
    await cleanupRtc()
  }

  async function requestRemoteHangup(currentSession: LiveSession, reason: string) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        sendRaw({
          type: 5,
          live_id: currentSession.liveId,
          seq_id: seq++,
          payload: { hangup: { hangup_reason: reason } },
        })
      } catch {
        // 信令不可用时继续走 HTTP 挂断
      }
    }
    return hangupViaApi(currentSession.sessionId, reason)
  }

  function buildCreateBody() {
    return {
      ...form,
      contactId: form.contactId || undefined,
      knowledgeText: (form.knowledgeText || '').trim() || undefined,
      knowledgeTitle: (form.knowledgeTitle || '').trim() || undefined,
      knowledgeUri: (form.knowledgeUri || '').trim() || undefined,
      greetingInstruction: (form.greetingInstruction || '').trim() || undefined,
      idleTimeoutSeconds: form.idleTimeoutSeconds || 300,
      injectMemory: injectMemoryForce.value ? true : memoryAutoInject.value ? undefined : false,
      moderation: form.moderation,
      extraMotion: form.extraMotion,
      vad: form.vad,
      llm: form.llm,
    }
  }

  function memorySubjectQuery() {
    const contactId = (form.contactId || '').trim()
    if (contactId) return { subjectType: 'contact', subjectId: contactId }
    return { subjectType: 'voice', subjectId: (form.voice || 'Tina').trim() || 'Tina' }
  }

  function showMemoryToast(text: string) {
    memoryToast.value = text
    if (memoryToastTimer != null) window.clearTimeout(memoryToastTimer)
    memoryToastTimer = window.setTimeout(() => {
      memoryToast.value = ''
      memoryToastTimer = null
    }, 1800)
  }

  async function loadMemorySettings() {
    const settings = await api<MemorySettings>('/api/live/memory/settings')
    memoryEnabled.value = settings.enabled
    memoryAutoInject.value = settings.autoInject
    return settings
  }

  async function patchMemorySettings(patch: Partial<Pick<MemorySettings, 'enabled' | 'autoInject'>>) {
    const previous = { enabled: memoryEnabled.value, autoInject: memoryAutoInject.value }
    if (patch.enabled != null) memoryEnabled.value = patch.enabled
    if (patch.autoInject != null) memoryAutoInject.value = patch.autoInject
    try {
      const next = await api<MemorySettings>('/api/live/memory/settings', {
        method: 'PUT',
        body: patch,
      })
      memoryEnabled.value = next.enabled
      memoryAutoInject.value = next.autoInject
      return next
    } catch (error) {
      memoryEnabled.value = previous.enabled
      memoryAutoInject.value = previous.autoInject
      throw error
    }
  }

  async function previewMemory() {
    const subject = memorySubjectQuery()
    const params = new URLSearchParams(subject)
    return api<MemoryPreview>(`/api/live/memory/preview?${params.toString()}`)
  }

  async function requestInjectMemory() {
    let preview: MemoryPreview
    try {
      preview = await previewMemory()
    } catch {
      showMemoryToast('记忆预览失败')
      return
    }
    if (!preview.enabled) {
      showMemoryToast('无痕模式已关闭，不会注入')
      return
    }
    if (!preview.chars) {
      showMemoryToast('暂无历史记忆')
      return
    }
    const already = (session.value?.memoryInjectedChars || 0) > 0
    injectMemoryForce.value = true
    if (inCall.value && already) {
      showMemoryToast('已注入过，下一通将强制刷新')
      return
    }
    if (inCall.value) {
      showMemoryToast(`下一通将注入记忆（${preview.chars} 字）`)
      return
    }
    showMemoryToast(`已注入记忆（${preview.chars} 字）`)
  }

  async function start(remoteVideo?: HTMLVideoElement | null, localVideo?: HTMLVideoElement | null) {
    if (!canStart.value) return
    const generation = markCallCancelled()
    errorText.value = ''
    transcripts.value = []
    wsReady.value = false
    rtcReady.value = false
    micEnabled.value = true
    cameraEnabled.value = true
    signalRetry.value = 0
    callStartedAt = Date.now()
    state.value = 'creating'
    try {
      const created = await api<LiveSession>('/api/live/sessions', {
        method: 'POST',
        body: buildCreateBody(),
      })
      injectMemoryForce.value = false
      session.value = created
      if (generation !== callGeneration) {
        await hangupViaApi(created.sessionId, 'user_end').catch(() => undefined)
        await teardownLocalCall()
        state.value = 'ended'
        return
      }
      pushTranscript('system', `Live 已创建：${created.liveId}`)
      options.onCallStarted?.(created)
      state.value = 'connecting_signal'
      allowReconnect = true
      await connectSignal(created, generation)
      if (generation !== callGeneration) {
        await hangupViaApi(created.sessionId, 'user_end').catch(() => undefined)
        await teardownLocalCall()
        state.value = 'ended'
        return
      }
      state.value = 'joining_rtc'
      const joined = await rtc.join(rtcFromSession(created), form.callMode, remoteVideo, localVideo)
      if (generation !== callGeneration) {
        await hangupViaApi(created.sessionId, 'user_end').catch(() => undefined)
        await teardownLocalCall()
        state.value = 'ended'
        return
      }
      rtcReady.value = true
      if (form.callMode === 'video') {
        cameraEnabled.value = joined.localCameraReady
        if (!joined.localCameraReady) {
          errorText.value = `${CAMERA_BUSY_HINT} 本地预览已关闭，数字人视频仍继续。关掉占用软件后可再点摄像头。`
          pushTranscript('system', errorText.value)
        }
      }
      state.value = 'waiting_ready'
      startHeartbeat(created.sessionId)
      sendConnInit()
    } catch (error: any) {
      state.value = 'failed'
      errorText.value = describeRtcError(error, '启动实时数字人失败')
      pushTranscript('system', errorText.value)
      if (session.value) {
        await hangupViaApi(session.value.sessionId, 'client_start_failed').catch(() => undefined)
      }
      closeSignal()
      await cleanupRtc()
    }
  }

  async function attach(created: LiveSession, remoteVideo?: HTMLVideoElement | null, localVideo?: HTMLVideoElement | null) {
    const generation = markCallCancelled()
    errorText.value = ''
    transcripts.value = []
    wsReady.value = false
    rtcReady.value = false
    micEnabled.value = true
    cameraEnabled.value = true
    signalRetry.value = 0
    callStartedAt = Date.now()
    form.callMode = created.callMode || form.callMode
    state.value = 'connecting_signal'
    session.value = created
    try {
      options.onCallStarted?.(created)
      allowReconnect = true
      await connectSignal(created, generation)
      if (generation !== callGeneration) {
        await hangupViaApi(created.sessionId, 'user_end').catch(() => undefined)
        await teardownLocalCall()
        state.value = 'ended'
        return
      }
      state.value = 'joining_rtc'
      const joined = await rtc.join(rtcFromSession(created), form.callMode, remoteVideo, localVideo)
      if (generation !== callGeneration) {
        await hangupViaApi(created.sessionId, 'user_end').catch(() => undefined)
        await teardownLocalCall()
        state.value = 'ended'
        return
      }
      rtcReady.value = true
      if (form.callMode === 'video') {
        cameraEnabled.value = joined.localCameraReady
        if (!joined.localCameraReady) {
          errorText.value = `${CAMERA_BUSY_HINT} 本地预览已关闭，数字人视频仍继续。关掉占用软件后可再点摄像头。`
          pushTranscript('system', errorText.value)
        }
      }
      state.value = 'waiting_ready'
      startHeartbeat(created.sessionId)
      sendConnInit()
    } catch (error: any) {
      state.value = 'failed'
      errorText.value = describeRtcError(error, '接入课堂失败')
      pushTranscript('system', errorText.value)
      closeSignal()
      await cleanupRtc()
    }
  }

  async function loadVoiceOptions(force = false) {
    if (!force && voiceCatalogReady.value && voiceOptions.value.length) {
      return voiceOptions.value
    }
    try {
      const catalog = await api<LiveVoiceCatalog>('/api/live/voices')
      voiceOptions.value = Array.isArray(catalog?.voices) && catalog.voices.length
        ? catalog.voices
        : [{ id: 'Tina', name: 'Tina', language: 'zh' }]
      if (!form.voice || form.voice === 'Tina') {
        form.voice = catalog?.defaultVoiceId || form.voice || 'Tina'
      }
      if (!form.voice && catalog?.defaultVoiceId) form.voice = catalog.defaultVoiceId
    } catch {
      voiceOptions.value = [{ id: 'Tina', name: 'Tina', language: 'zh' }]
    } finally {
      voiceCatalogReady.value = true
    }
    return voiceOptions.value
  }

  async function cloneVoice(input: { audioUrl: string; voice: string; text?: string }) {
    const created = await api<Record<string, unknown>>('/api/live/voices/clone', { method: 'POST', body: input })
    voiceCatalogReady.value = false
    await loadVoiceOptions(true)
    const voiceId = input.voice.trim()
    if (voiceId) {
      if (!voiceOptions.value.some(option => option.id === voiceId)) {
        voiceOptions.value = [{ id: voiceId, name: voiceId }, ...voiceOptions.value]
      }
      form.voice = voiceId
    }
    return created
  }

  async function connectSignal(activeSession: LiveSession, generation: number) {
    await openSignalOnce(activeSession, generation)
  }

  async function openSignalOnce(activeSession: LiveSession, generation: number) {
    const ticket = options.transport
      ? await options.transport.signalTicket(activeSession.sessionId)
      : await api<LiveSignalTicket>(`/api/live/sessions/${encodeURIComponent(activeSession.sessionId)}/signal-ticket`, { method: 'POST' })
    if (!ticket?.wsPath) {
      throw new Error('信令票据无效，无法连接课堂')
    }
    await new Promise<void>((resolve, reject) => {
      ws = new WebSocket(wsUrl(ticket.wsPath))
      let settled = false
      ws.onopen = () => {
        settled = true
        wsReady.value = true
        signalRetry.value = 0
        resolve()
      }
      ws.onerror = () => {
        if (!settled) {
          settled = true
          reject(new Error('信令连接失败，请检查会话状态或网络连通性'))
        }
      }
      ws.onmessage = event => handleSignal(String(event.data || ''))
      ws.onclose = () => {
        wsReady.value = false
        if (!settled) return
        if (!allowReconnect || generation !== callGeneration) return
        if (['ending', 'ended', 'failed'].includes(state.value)) return
        void retrySignal(activeSession, generation)
      }
    })
  }

  async function retrySignal(activeSession: LiveSession, generation: number) {
    if (generation !== callGeneration || !allowReconnect) return
    if (signalRetry.value >= MAX_SIGNAL_RETRIES) {
      state.value = 'failed'
      errorText.value = `信令重连已用尽 ${MAX_SIGNAL_RETRIES}/${MAX_SIGNAL_RETRIES}。请检查网络后重新发起，勿等待假画面。`
      pushTranscript('system', errorText.value)
      allowReconnect = false
      await hangupViaApi(activeSession.sessionId, 'signal_lost').catch(() => undefined)
      await teardownLocalCall()
      return
    }
    signalRetry.value += 1
    const attempt = signalRetry.value
    pushTranscript('system', `信令断开，正在换票重连 ${attempt}/${MAX_SIGNAL_RETRIES}…`)
    await sleep(700 * attempt)
    if (generation !== callGeneration || !allowReconnect) return
    try {
      await openSignalOnce(activeSession, generation)
      if (state.value === 'ready' || state.value === 'waiting_ready') sendConnInit()
    } catch (error: any) {
      pushTranscript('system', describeRtcError(error, '信令重连失败'))
      await retrySignal(activeSession, generation)
    }
  }

  function handleSignal(raw: string) {
    try {
      const data = JSON.parse(raw)
      const ack = data?.payload?.conn_init_ack
      if (ack) {
        if (ack.success) {
          state.value = 'ready'
          pushTranscript('system', '控制链路已就绪')
        } else if (ack.error_code === 'NOT_READY') {
          state.value = 'waiting_ready'
          pushTranscript('system', '数字人渲染侧准备中，稍后自动重试')
          window.setTimeout(sendConnInit, 2500)
        } else {
          throw new Error(ack.error_msg || ack.error_code || '控制链路初始化失败')
        }
        return
      }
      if (data?.type === 6) {
        const reason = String(data?.payload?.hangup?.hangup_reason || 'unknown')
        const sid = session.value?.sessionId
        markCallCancelled()
        state.value = 'ended'
        pushTranscript('system', `服务端已挂断：${reason}`)
        void (async () => {
          if (sid) await hangupViaApi(sid, reason).catch(() => undefined)
          await teardownLocalCall()
        })()
        return
      }
      const payload = data?.payload || {}
      const text = payload.text || payload.transcript || payload.content || payload.text_msg?.content
      if (text) {
        const rawRole = String(payload.role || payload.speaker || payload.from || payload.text_msg?.role || '').toLowerCase()
        const role: LiveTranscriptItem['role'] = ['user', 'human', 'local', 'customer'].includes(rawRole)
          ? 'user'
          : rawRole === 'system'
            ? 'system'
            : 'avatar'
        pushTranscript(role, String(text))
      }
    } catch (error: any) {
      pushTranscript('system', raw)
      if (error?.message) errorText.value = error.message
    }
  }

  function sendConnInit() {
    sendRaw({
      type: 1,
      live_id: session.value?.liveId,
      seq_id: seq++,
      payload: { conn_init: { version: 1 } },
    })
  }

  function sendText(content: string) {
    const text = content.trim()
    if (!text) return
    pushTranscript('user', text)
    sendRaw({
      type: 99,
      live_id: session.value?.liveId,
      seq_id: seq++,
      payload: {
        text_msg: {
          msg_id: safeId('msg'),
          content: text,
          timestamp: Date.now(),
        },
      },
    })
  }

  function interrupt() {
    sendRaw({ type: 7, live_id: session.value?.liveId, seq_id: seq++, payload: {} })
    pushTranscript('system', '已发送打断')
  }

  async function hangup() {
    const currentSession = session.value
    markCallCancelled()
    stopHeartbeat()
    if (!currentSession) {
      state.value = 'ended'
      await teardownLocalCall()
      return
    }
    state.value = 'ending'
    try {
      session.value = await requestRemoteHangup(currentSession, 'user_end')
      state.value = 'ended'
      pushTranscript('system', '会话已结束')
    } catch (error: any) {
      errorText.value = describeRtcError(error, '挂断失败')
      state.value = 'failed'
    } finally {
      await teardownLocalCall()
    }
  }

  async function refreshSession(sync = false) {
    if (!session.value) return
    session.value = await api<LiveSession>(`/api/live/sessions/${encodeURIComponent(session.value.sessionId)}${sync ? '?sync=true' : ''}`)
  }

  function sendRaw(payload: unknown) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      throw new Error('信令连接未就绪')
    }
    ws.send(JSON.stringify(payload))
  }

  async function setMicEnabled(enabled: boolean) {
    const previous = micEnabled.value
    try {
      await rtc.setMicEnabled(enabled)
      micEnabled.value = enabled
      errorText.value = ''
    } catch (error: any) {
      micEnabled.value = previous
      errorText.value = describeRtcError(error, '麦克风切换失败，请检查浏览器麦克风权限和设备占用情况')
      pushTranscript('system', errorText.value)
      throw error
    }
  }

  async function setCameraEnabled(enabled: boolean) {
    const previous = cameraEnabled.value
    try {
      await rtc.setCameraEnabled(enabled)
      cameraEnabled.value = enabled
      errorText.value = ''
    } catch (error: any) {
      cameraEnabled.value = previous
      errorText.value = describeRtcError(error, '摄像头切换失败，请检查浏览器权限，或关掉正在占用摄像头的直播/会议软件')
      pushTranscript('system', errorText.value)
      throw error
    }
  }

  function closeSignal() {
    allowReconnect = false
    if (ws) {
      ws.close()
      ws = null
    }
    wsReady.value = false
  }

  async function cleanupRtc() {
    await rtc.leave().catch(() => undefined)
    rtcReady.value = false
    const endedSession = session.value
    const durationSeconds = callStartedAt ? Math.max(1, Math.round((Date.now() - callStartedAt) / 1000)) : 0
    if (endedSession && ['ended', 'failed'].includes(state.value)) {
      options.onCallEnded?.({ session: endedSession, transcripts: [...transcripts.value], durationSeconds })
    }
    callStartedAt = 0
  }

  onBeforeUnmount(() => {
    if (memoryToastTimer != null) window.clearTimeout(memoryToastTimer)
    void hangup().catch(() => undefined)
  })

  return {
    form,
    state,
    errorText,
    session,
    wsReady,
    rtcReady,
    micEnabled,
    cameraEnabled,
    transcripts,
    voiceOptions: resolvedVoiceOptions,
    canStart,
    canInteract,
    inCall,
    signalRetry,
    memoryEnabled,
    memoryAutoInject,
    injectMemoryForce,
    memoryToast,
    loadMemorySettings,
    patchMemorySettings,
    requestInjectMemory,
    loadVoiceOptions,
    cloneVoice,
    start,
    attach,
    sendText,
    interrupt,
    hangup,
    refreshSession,
    setMicEnabled,
    setCameraEnabled,
  }
}

async function hangupSessionRequest(sessionId: string, reason: string) {
  return api<LiveSession>(`/api/live/sessions/${encodeURIComponent(sessionId)}/hangup`, {
    method: 'POST',
    body: { reason },
  })
}
