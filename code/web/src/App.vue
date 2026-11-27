<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, fetchBootstrap, type BootstrapInfo } from './api/client'
import { eduLogout } from './api/edu'
import { useLiveSession } from './composables/useLiveSession'
import type { LiveContact, LiveSession, LiveTranscriptItem } from './types'
import ConfigPanel from './components/ConfigPanel.vue'
import CallStage from './components/CallStage.vue'
import VoiceManager from './components/VoiceManager.vue'
import ContactsPanel from './components/ContactsPanel.vue'
import HistoryPanel from './components/HistoryPanel.vue'
import OpsRail from './components/OpsRail.vue'

type Tab = 'call' | 'voices' | 'contacts' | 'history'
const TABS: Tab[] = ['call', 'voices', 'contacts', 'history']

const route = useRoute()
const router = useRouter()

const live = useLiveSession({
  onCallStarted: () => {
    void refreshHistorySoon()
  },
  onCallEnded: payload => {
    void saveCallHistory(payload.session, payload.transcripts)
    void refreshHistorySoon()
  },
})

const bootstrap = ref<BootstrapInfo | null>(null)
const tab = ref<Tab>('call')
const contacts = ref<LiveContact[]>([])
const historyVersion = ref(0)
const stageRef = ref<{ startCall: () => Promise<void> } | null>(null)
const elapsed = ref(0)
let timer: number | null = null

const hudKey = computed(() => {
  const s = live.state.value
  if (s === 'ready') return 'ready'
  if (s === 'failed') return 'fault'
  if (s === 'waiting_ready') return 'think'
  if (['creating', 'connecting_signal', 'joining_rtc', 'ending'].includes(s)) return 'link'
  return 'idle'
})

const hudLabel = computed(() => {
  const map: Record<string, string> = {
    idle: 'STANDBY',
    creating: 'LINK',
    connecting_signal: 'LINK',
    joining_rtc: 'LINK',
    waiting_ready: 'THINK',
    ready: 'SPEAK',
    ending: 'LINK',
    ended: 'STANDBY',
    failed: 'FAULT',
  }
  return map[live.state.value] || live.state.value.toUpperCase()
})

const brandSub = computed(() => {
  if (tab.value === 'voices') return 'VOICE MATRIX'
  if (tab.value === 'contacts') return 'CONTACTS'
  if (tab.value === 'history') return 'ARCHIVE'
  return 'REALTIME DIGITAL HUMAN'
})

watch(
  () => live.inCall.value,
  active => {
    if (timer != null) {
      window.clearInterval(timer)
      timer = null
    }
    if (active) {
      elapsed.value = 0
      timer = window.setInterval(() => {
        elapsed.value += 1
      }, 1000)
    }
  },
)

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function handleUnauthorized() {
  void logout()
}

onMounted(async () => {
  applyPanelFromRoute()
  window.addEventListener('dhl:unauthorized', handleUnauthorized)
  try {
    bootstrap.value = await fetchBootstrap()
  } catch {
    bootstrap.value = null
  }
  void live.loadVoiceOptions()
  void live.loadMemorySettings().catch(() => undefined)
})

onBeforeUnmount(() => {
  window.removeEventListener('dhl:unauthorized', handleUnauthorized)
  if (historyTimer != null) window.clearTimeout(historyTimer)
  if (timer != null) window.clearInterval(timer)
})

function applyPanelFromRoute() {
  const panel = String(route.query.panel || 'call')
  if (TABS.includes(panel as Tab)) tab.value = panel as Tab
}

watch(
  () => route.query.panel,
  () => applyPanelFromRoute(),
)

function switchTab(next: Tab) {
  tab.value = next
  void router.replace({ query: { panel: next } })
}

function openSetup() {
  void router.push('/setup')
}

function openEdu() {
  void router.push('/s/home')
}

function openAdmin() {
  void router.push('/admin')
}

async function logout() {
  await eduLogout().catch(() => undefined)
  await router.replace('/login')
}

function useContactForCall(contact: LiveContact) {
  live.form.persona = contact.persona || live.form.persona
  live.form.imageUri = contact.avatarUri || live.form.imageUri
  live.form.voice = contact.voice || live.form.voice
  live.form.knowledgeTitle = contact.knowledgeTitle || ''
  live.form.knowledgeUri = contact.knowledgeUri || ''
  live.form.knowledgeText = contact.knowledgeText || ''
  live.form.contactId = contact.id
  switchTab('call')
}

async function saveCallHistory(session: LiveSession | null, transcripts: LiveTranscriptItem[]) {
  const contactId = session?.contactId || live.form.contactId
  const dialog = transcripts.filter(item => item.role === 'user' || item.role === 'avatar')
  if (!contactId || dialog.length === 0) return
  try {
    await api(`/api/live/contacts/${encodeURIComponent(contactId)}/call-history`, {
      method: 'POST',
      body: {
        sessionId: session?.sessionId,
        callMode: session?.callMode || live.form.callMode,
        messages: dialog.map(item => ({ id: item.id, role: item.role, content: item.text })),
      },
    })
  } catch {
    // 通话转写保存失败不打扰用户
  }
}

let historyTimer: number | null = null
function refreshHistorySoon() {
  if (historyTimer != null) window.clearTimeout(historyTimer)
  historyTimer = window.setTimeout(() => {
    historyVersion.value += 1
    historyTimer = null
  }, 800)
}

async function unifiedStart() {
  await stageRef.value?.startCall()
}
</script>

<template>
  <div class="shell">
    <header class="hud">
      <div class="brand">
        <div class="brand-mark" />
        <div>
          AETHER LINK
          <div class="brand-sub">{{ brandSub }}</div>
        </div>
        <span v-if="bootstrap" class="badge">{{ bootstrap.providerLabel }}</span>
      </div>
      <div class="hud-right">
        <a class="badge hud-link" href="/s/home" title="启明老师 · 课堂" @click.prevent="openEdu">教育</a>
        <a class="badge hud-link" href="/admin" title="账号与权限" @click.prevent="openAdmin">权限</a>
        <a class="badge hud-link" href="/setup" title="服务配置台" @click.prevent="openSetup">配置台</a>
        <a
          class="badge hud-link"
          href="https://platform.vidu.com/docs/api-reference/digital-human/realtime-avatar-standard"
          target="_blank"
          rel="noopener noreferrer"
          title="Vidu 实时数字人 API 文档"
        >API 文档</a>
        <div class="status" :data-k="hudKey"><span class="dot" />{{ hudLabel }}</div>
        <div class="timer">{{ formatDuration(elapsed) }}</div>
        <button class="badge hud-link" type="button" data-testid="OPS-LOGOUT" @click="logout">退出</button>
      </div>
    </header>

    <OpsRail :active="tab" @panel="switchTab" />

    <CallStage ref="stageRef" :live="live" @start="unifiedStart" />

    <aside class="drawer">
      <ConfigPanel
        v-show="tab === 'call'"
        :live="live"
        :bootstrap="bootstrap"
        @go-voices="switchTab('voices')"
        @start="unifiedStart"
      />
      <VoiceManager
        v-show="tab === 'voices'"
        :live="live"
        :clone-enabled="bootstrap?.cloneEnabled ?? false"
      />
      <ContactsPanel
        v-show="tab === 'contacts'"
        :live="live"
        :contacts="contacts"
        :chat-enabled="bootstrap?.chatEnabled ?? false"
        @contacts-changed="list => (contacts = list)"
        @use-for-call="useContactForCall"
      />
      <HistoryPanel v-show="tab === 'history'" :version="historyVersion" />
    </aside>
  </div>
</template>
