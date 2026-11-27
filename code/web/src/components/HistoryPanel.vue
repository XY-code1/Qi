<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../api/client'
import type { LiveSession, LiveSessionMessage, MemoryCard, MemorySettings } from '../types'

const props = defineProps<{ version: number }>()

const sessions = ref<LiveSession[]>([])
const cards = ref<MemoryCard[]>([])
const settings = ref<MemorySettings>({ enabled: true, autoInject: true, summaryThreshold: 20 })
const loading = ref(false)
const expandedId = ref<string | null>(null)
const messagesBySession = ref<Record<string, LiveSessionMessage[]>>({})
const editingId = ref<string | null>(null)
const editDraft = ref('')
const busyId = ref('')
const errorText = ref('')
const settingsError = ref('')

const version = computed(() => props.version)

onMounted(() => void refresh())
watch(version, () => void refresh())

async function refresh() {
  loading.value = true
  errorText.value = ''
  try {
    const [nextSessions, nextCards, nextSettings] = await Promise.all([
      api<LiveSession[]>('/api/live/sessions?limit=30'),
      api<MemoryCard[]>('/api/live/memory/cards'),
      api<MemorySettings>('/api/live/memory/settings'),
    ])
    sessions.value = nextSessions
    cards.value = nextCards
    settings.value = nextSettings
  } catch (error: any) {
    errorText.value = error?.message || '刷新失败'
  } finally {
    loading.value = false
  }
}

async function patchSettings(patch: Partial<MemorySettings>) {
  const previous = { ...settings.value }
  settings.value = { ...settings.value, ...patch }
  settingsError.value = ''
  try {
    settings.value = await api<MemorySettings>('/api/live/memory/settings', {
      method: 'PUT',
      body: patch,
    })
  } catch (error: any) {
    settings.value = previous
    settingsError.value = error?.message || '设置更新失败'
  }
}

async function toggleSession(session: LiveSession) {
  const id = session.sessionId
  if (expandedId.value === id) {
    expandedId.value = null
    return
  }
  expandedId.value = id
  if (messagesBySession.value[id]) return
  try {
    messagesBySession.value = {
      ...messagesBySession.value,
      [id]: await api<LiveSessionMessage[]>(`/api/live/sessions/${encodeURIComponent(id)}/messages`),
    }
  } catch (error: any) {
    errorText.value = error?.message || '加载会话消息失败'
  }
}

function startEdit(card: MemoryCard) {
  editingId.value = card.id
  editDraft.value = card.content
}

function cancelEdit() {
  editingId.value = null
  editDraft.value = ''
}

async function saveEdit(card: MemoryCard) {
  busyId.value = card.id
  errorText.value = ''
  try {
    const next = await api<MemoryCard>(`/api/live/memory/${encodeURIComponent(card.id)}`, {
      method: 'PUT',
      body: { content: editDraft.value },
    })
    cards.value = cards.value.map(item => (item.id === card.id ? next : item))
    cancelEdit()
  } catch (error: any) {
    errorText.value = error?.message || '保存记忆失败'
  } finally {
    busyId.value = ''
  }
}

async function removeCard(card: MemoryCard) {
  if (!window.confirm(`删除「${subjectLabel(card)}」的长期记忆？会话消息会保留。`)) return
  busyId.value = card.id
  errorText.value = ''
  try {
    await api(`/api/live/memory/${encodeURIComponent(card.id)}`, { method: 'DELETE' })
    cards.value = cards.value.filter(item => item.id !== card.id)
    if (editingId.value === card.id) cancelEdit()
  } catch (error: any) {
    errorText.value = error?.message || '删除记忆失败'
  } finally {
    busyId.value = ''
  }
}

async function regenerateCard(card: MemoryCard) {
  busyId.value = card.id
  errorText.value = ''
  try {
    await api(`/api/live/memory/${encodeURIComponent(card.id)}/summarize`, { method: 'POST' })
    await waitAndRefreshCards()
  } catch (error: any) {
    errorText.value = error?.message || '重新生成失败'
  } finally {
    busyId.value = ''
  }
}

async function summarizeSession(sessionId: string) {
  busyId.value = sessionId
  errorText.value = ''
  try {
    await api(`/api/live/sessions/${encodeURIComponent(sessionId)}/memory/summarize`, { method: 'POST' })
    await waitAndRefreshCards()
  } catch (error: any) {
    errorText.value = error?.message || '摘要入队失败'
  } finally {
    busyId.value = ''
  }
}

async function waitAndRefreshCards() {
  await new Promise(resolve => window.setTimeout(resolve, 900))
  cards.value = await api<MemoryCard[]>('/api/live/memory/cards')
}

function subjectLabel(card: MemoryCard) {
  return card.subjectType === 'contact' ? `联系人 ${card.subjectId.slice(0, 8)}…` : `音色 ${card.subjectId}`
}

function statusBadge(status: string) {
  if (['ended', 'closed', 'cancelled'].includes(status)) return { text: '已结束', cls: '' }
  if (status === 'failed') return { text: '失败', cls: 'err' }
  if (['ready', 'signal_connected'].includes(status)) return { text: '通话中', cls: 'ok' }
  return { text: status, cls: 'warn' }
}

function formatTime(iso?: string | null) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatSeconds(seconds?: number) {
  const value = Math.max(0, Number(seconds || 0))
  const m = Math.floor(value / 60)
  const s = value % 60
  return `${m} 分 ${String(s).padStart(2, '0')} 秒`
}
</script>

<template>
  <div>
    <div class="row" style="margin-bottom:12px">
      <h2 style="margin:0">HISTORY</h2>
      <button class="btn small" style="margin-left:auto" :disabled="loading" @click="refresh">刷新</button>
    </div>
    <div v-if="errorText" class="fault">{{ errorText }}</div>

    <h3 class="preset-title">长期记忆设置</h3>
    <div class="field">
      <label class="adv-toggle" :class="{ on: settings.enabled }" style="display:block;margin-bottom:8px">
        <span class="adv-toggle-head">
          <input
            data-testid="tog-archive-memory-enabled"
            type="checkbox"
            :checked="settings.enabled"
            @change="patchSettings({ enabled: ($event.target as HTMLInputElement).checked })"
          />
          记忆功能总开关
        </span>
      </label>
      <label class="adv-toggle" :class="{ on: settings.autoInject }" style="display:block;margin-bottom:8px">
        <span class="adv-toggle-head">
          <input
            data-testid="tog-archive-memory-auto-inject"
            type="checkbox"
            :checked="settings.autoInject"
            @change="patchSettings({ autoInject: ($event.target as HTMLInputElement).checked })"
          />
          自动注入记忆
        </span>
      </label>
      <label>摘要阈值 <span class="timer">{{ settings.summaryThreshold }}</span></label>
      <input
        data-testid="inp-summary-threshold"
        type="range"
        min="4"
        max="200"
        :value="settings.summaryThreshold"
        @change="patchSettings({ summaryThreshold: Number(($event.target as HTMLInputElement).value) })"
      />
      <p class="hint" style="margin-top:8px">关闭总开关=无痕。阈值是单会话消息数，达线后滚动融合。</p>
      <div v-if="settingsError" class="fault">{{ settingsError }}</div>
    </div>

    <h3 class="preset-title">记忆卡片</h3>
    <div v-for="card in cards" :key="card.id" class="card" data-testid="memory-card">
      <div class="card-title">
        {{ subjectLabel(card) }}
        <span class="chip" :class="editingId === card.id ? '' : 'ok'">
          {{ editingId === card.id ? '编辑中' : `rolling v${card.version}` }}
        </span>
      </div>
      <div class="card-sub">{{ card.content.length }} 字 · {{ formatTime(card.updatedAt) }}</div>
      <template v-if="editingId === card.id">
        <textarea v-model="editDraft" class="mem-edit" data-testid="mem-edit" />
        <div class="actions" style="margin:8px 0 0;justify-content:flex-end">
          <button class="btn small" :disabled="busyId === card.id" @click="saveEdit(card)">保存</button>
          <button class="btn small" :disabled="busyId === card.id" @click="cancelEdit">取消</button>
        </div>
      </template>
      <template v-else>
        <p class="mem-body">{{ card.content }}</p>
        <div class="actions" style="margin:8px 0 0;justify-content:flex-end">
          <button class="btn small" data-testid="btn-memory-edit" :disabled="busyId === card.id" @click="startEdit(card)">编辑</button>
          <button class="btn small" data-testid="btn-memory-regen" :disabled="busyId === card.id" @click="regenerateCard(card)">重生</button>
          <button class="btn small" data-testid="btn-memory-delete" style="color:var(--danger)" :disabled="busyId === card.id" @click="removeCard(card)">删除</button>
        </div>
      </template>
    </div>
    <div v-if="!cards.length && !loading" class="empty">还没有长期记忆。通完一轮并生成摘要后会出现在这里。</div>
    <p class="hint">一张卡片 = 一个联系人或音色的最新长期记忆。删除只清 rolling，会话消息仍保留。</p>

    <h3 class="preset-title">会话记录</h3>
    <div
      v-for="session in sessions"
      :key="session.sessionId"
      class="card"
      style="cursor:pointer"
      @click="toggleSession(session)"
    >
      <div class="card-title">
        {{ formatTime(session.createdAt) || '刚创建' }}
        <span class="chip" :class="statusBadge(session.status).cls">{{ statusBadge(session.status).text }}</span>
      </div>
      <div class="card-sub">
        {{ session.callMode === 'video' ? '视频' : '语音' }}
        · 计费 <span class="timer">{{ formatSeconds(session.billedSeconds) }}</span>
        <template v-if="session.hangupReason"> · {{ session.hangupReason }}</template>
      </div>
      <template v-if="expandedId === session.sessionId">
        <div v-if="messagesBySession[session.sessionId]?.length" class="archive-log" data-testid="archive-log">
          <div
            v-for="item in messagesBySession[session.sessionId]"
            :key="item.id"
            class="archive-line"
            :class="{ me: item.role === 'user' }"
          >{{ item.content }}</div>
        </div>
        <p v-else class="hint" style="margin-top:8px">这条会话还没有落库的对话。</p>
        <div class="actions" style="margin:8px 0 0;justify-content:flex-end" @click.stop>
          <button
            class="btn small"
            data-testid="btn-session-summarize"
            :disabled="busyId === session.sessionId"
            @click="summarizeSession(session.sessionId)"
          >立即生成摘要</button>
        </div>
      </template>
    </div>
    <div v-if="!sessions.length && !loading" class="empty">还没有通话记录</div>
  </div>
</template>
