export type LiveCallMode = 'audio' | 'video'

export interface LiveVoiceOption {
  id: string
  name: string
  language?: string
  description?: string
  source?: 'official' | 'upstream' | 'custom' | string
  state?: string
  demoAudio?: string
  cloneError?: string
}

export interface LiveRtcInfo {
  app_id?: string
  appId?: string
  channel_id?: string
  channelId?: string
  user_id?: string
  userId?: string
  gslb?: string[] | string
  nonce?: string
  token?: string
  timestamp?: number | string
  token_expire_at?: number | string
  tokenExpireAt?: number | string
}

export interface LiveCreateSessionInput {
  callMode: LiveCallMode
  persona: string
  imageUri: string
  voice?: string
  greetingInstruction?: string
  knowledgeTitle?: string
  knowledgeUri?: string
  knowledgeText?: string
  enableTranscription?: boolean
  contactId?: string
  idleTimeoutSeconds?: number
  injectMemory?: boolean
  moderation?: unknown
  extraMotion?: unknown
  vad?: unknown
  llm?: unknown
}

export interface LiveSession {
  sessionId: string
  liveId: string
  callMode: LiveCallMode
  persona?: string
  avatarUri?: string
  voice?: string
  status: string
  rtc?: LiveRtcInfo
  rtcAppId?: string
  rtcChannelId?: string
  rtcUserId?: string
  rtcToken?: string
  rtcTokenExpireAt?: number | string
  billedSeconds?: number
  contactId?: string | null
  memorySubjectType?: string | null
  memorySubjectId?: string | null
  memoryInjectedChars?: number
  hangupReason?: string
  errorMessage?: string
  createdAt?: string
  startedAt?: string
  endedAt?: string
}

export interface LiveSignalTicket {
  ticket: string
  expiresAt: string
  wsPath: string
}

export interface LiveVoiceCatalog {
  voices: LiveVoiceOption[]
  defaultVoiceId?: string
  defaultVoiceName?: string
  source?: string
  customVoiceSyncSucceeded?: boolean
}

export interface LiveTranscriptItem {
  id: string
  role: 'system' | 'user' | 'avatar'
  text: string
  at: number
}

export interface LiveContact {
  id: string
  name: string
  relation: string
  userNickname: string
  persona: string
  memory: string
  speechStyle: string
  voice: string
  avatarUri: string
  knowledgeTitle: string
  knowledgeUri: string
  knowledgeText?: string
  createdAt?: string
  updatedAt?: string
  lastMessage: string
  pinned?: boolean
}

export interface LiveContactMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  model?: string
  createdAt?: string
}

export interface MemorySettings {
  enabled: boolean
  autoInject: boolean
  summaryThreshold: number
}

export interface MemoryCard {
  id: string
  subjectType: 'contact' | 'voice' | string
  subjectId: string
  sessionId?: string | null
  content: string
  type: string
  tokenCount: number
  version: number
  status: string
  lastError?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export interface LiveSessionMessage {
  id: string
  sessionId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  createdAt?: string | null
}

export interface MemoryPreview {
  subjectType: string
  subjectId: string
  enabled: boolean
  autoInject: boolean
  chars: number
  preview: string
  wrapped: string
}

export interface LiveCreateContactInput {
  name: string
  relation?: string
  userNickname?: string
  persona?: string
  memory?: string
  speechStyle?: string
  voice?: string
  avatarUri?: string
  knowledgeTitle?: string
  knowledgeUri?: string
  knowledgeText?: string
  lastMessage?: string
  pinned?: boolean
}
