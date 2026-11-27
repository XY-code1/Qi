<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { useLiveSession } from '../composables/useLiveSession'
import { api } from '../api/client'
import AvatarUriField from './AvatarUriField.vue'
import type { LiveContact, LiveContactMessage, LiveCreateContactInput } from '../types'

const props = defineProps<{
  live: ReturnType<typeof useLiveSession>
  contacts: LiveContact[]
  chatEnabled: boolean
}>()

const emit = defineEmits<{
  (e: 'contacts-changed', list: LiveContact[]): void
  (e: 'use-for-call', contact: LiveContact): void
}>()

const live = computed(() => props.live)
const list = ref<LiveContact[]>([])
const loading = ref(false)
const query = ref('')
const editorVisible = ref(false)
const editingId = ref<string | null>(null)
const editorForm = ref<LiveCreateContactInput>(emptyForm())
const chatContact = ref<LiveContact | null>(null)
const chatMessages = ref<LiveContactMessage[]>([])
const chatDraft = ref('')
const chatBusy = ref(false)

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return list.value
  return list.value.filter(item =>
    [item.name, item.relation, item.userNickname, item.lastMessage].join(' ').toLowerCase().includes(q),
  )
})

function emptyForm(): LiveCreateContactInput {
  return {
    name: '',
    relation: '',
    userNickname: '',
    persona: '',
    memory: '',
    speechStyle: '',
    voice: 'Tina',
    avatarUri: '',
    knowledgeTitle: '',
    knowledgeUri: '',
    knowledgeText: '',
    pinned: false,
  }
}

onMounted(() => void refresh())

async function refresh() {
  loading.value = true
  try {
    list.value = await api<LiveContact[]>('/api/live/contacts')
    emit('contacts-changed', list.value)
  } catch {
    // 列表失败静默，面板内提示空态
  } finally {
    loading.value = false
  }
}

function openCreate() {
  editingId.value = null
  editorForm.value = emptyForm()
  editorVisible.value = true
}

function openEdit(contact: LiveContact) {
  editingId.value = contact.id
  editorForm.value = {
    name: contact.name,
    relation: contact.relation,
    userNickname: contact.userNickname,
    persona: contact.persona,
    memory: contact.memory,
    speechStyle: contact.speechStyle,
    voice: contact.voice || 'Tina',
    avatarUri: contact.avatarUri || '',
    knowledgeTitle: contact.knowledgeTitle,
    knowledgeUri: contact.knowledgeUri,
    knowledgeText: contact.knowledgeText || '',
    pinned: Boolean(contact.pinned),
  }
  editorVisible.value = true
}

async function saveEditor() {
  if (!editorForm.value.name.trim()) return
  const body = { ...editorForm.value }
  try {
    if (editingId.value) {
      await api(`/api/live/contacts/${encodeURIComponent(editingId.value)}`, { method: 'PUT', body })
    } else {
      await api('/api/live/contacts', { method: 'POST', body })
    }
    editorVisible.value = false
    await refresh()
  } catch (error: any) {
    alert(error?.message || '保存失败')
  }
}

async function removeContact(contact: LiveContact) {
  if (!window.confirm(`确定删除联系人「${contact.name}」？聊天记录将一并删除。`)) return
  try {
    await api(`/api/live/contacts/${encodeURIComponent(contact.id)}`, { method: 'DELETE' })
    if (chatContact.value?.id === contact.id) chatContact.value = null
    await refresh()
  } catch (error: any) {
    alert(error?.message || '删除失败')
  }
}

async function openChat(contact: LiveContact) {
  chatContact.value = contact
  chatDraft.value = ''
  try {
    chatMessages.value = await api<LiveContactMessage[]>(`/api/live/contacts/${encodeURIComponent(contact.id)}/messages?limit=60`)
  } catch (error: any) {
    chatMessages.value = []
    alert(error?.message || '聊天记录加载失败')
  }
}

async function sendChat() {
  const contact = chatContact.value
  const content = chatDraft.value.trim()
  if (!contact || !content || chatBusy.value) return
  chatBusy.value = true
  try {
    const result = await api<{ userMessage: LiveContactMessage; assistantMessage: LiveContactMessage }>(
      `/api/live/contacts/${encodeURIComponent(contact.id)}/messages`,
      { method: 'POST', body: { content } },
    )
    chatMessages.value.push(result.userMessage, result.assistantMessage)
    chatDraft.value = ''
    await refresh()
  } catch (error: any) {
    alert(error?.message || '发送失败')
  } finally {
    chatBusy.value = false
  }
}

function initial(contact: LiveContact) {
  return contact.name?.trim()?.slice(0, 1) || '人'
}
</script>

<template>
  <div>
    <div class="row" style="margin-bottom:12px">
      <h2 style="margin:0">CONTACTS</h2>
      <button class="btn small" style="margin-left:auto" @click="openCreate">＋ 新建</button>
    </div>
    <input v-model="query" class="search-input input" placeholder="搜索姓名 / 关系" />

    <div v-for="contact in filtered" :key="contact.id" class="card">
      <div class="row">
        <div class="avatar">
          <img v-if="contact.avatarUri" :src="contact.avatarUri" alt="" />
          <span v-else>{{ initial(contact) }}</span>
        </div>
        <div style="flex:1;min-width:0">
          <div class="card-title">
            {{ contact.name }}
            <span v-if="contact.pinned" class="chip ok">置顶</span>
            <span v-if="contact.relation" class="chip">{{ contact.relation }}</span>
          </div>
          <div class="card-sub">{{ contact.lastMessage || '还没有对话' }}</div>
        </div>
      </div>
      <div class="actions" style="margin:10px 0 0;justify-content:flex-end">
        <button class="btn small" @click="emit('use-for-call', contact)">通话</button>
        <button v-if="chatEnabled" class="btn small" @click="openChat(contact)">聊天</button>
        <button class="btn small" @click="openEdit(contact)">编辑</button>
        <button class="btn small" style="color:var(--danger)" @click="removeContact(contact)">删</button>
      </div>
    </div>
    <div v-if="!filtered.length && !loading" class="empty">
      {{ query.trim() ? '没有匹配的联系人' : '还没有联系人\n点右上角「＋ 新建」创建第一个数字人档案' }}
    </div>
    <p class="hint">
      未配置 OPENAI_* 时「聊天」按钮隐藏。打开
      <router-link to="/setup?tab=openai">配置台直达</router-link>
      填写后立即生效。置顶针在编辑层。
    </p>

    <Teleport to="body">
    <div v-if="editorVisible" class="modal-mask contact-sheet-mask" @click.self="editorVisible = false">
      <div class="modal contact-sheet">
        <h3>{{ editingId ? '编辑联系人' : '新建联系人' }}</h3>
        <p class="hint">数字人档案：形象与人设会在「用于通话」时带入右侧通话配置。</p>
        <div class="field">
          <label>姓名 *</label>
          <input v-model="editorForm.name" placeholder="例：小雅" />
        </div>
        <div class="row">
          <div class="field" style="flex:1">
            <label>关系</label>
            <input v-model="editorForm.relation" placeholder="例：课程助教" />
          </div>
          <div class="field" style="flex:1">
            <label>TA 如何称呼你</label>
            <input v-model="editorForm.userNickname" placeholder="例：老板" />
          </div>
        </div>
        <div class="field">
          <label>形象图</label>
          <AvatarUriField
            :model-value="editorForm.avatarUri || ''"
            @update:model-value="editorForm.avatarUri = $event"
          />
        </div>
        <div class="field">
          <label>人设（留空则按记忆/语气自动生成）</label>
          <textarea v-model="editorForm.persona" />
        </div>
        <div class="field">
          <label>记忆与背景</label>
          <textarea v-model="editorForm.memory" />
        </div>
        <div class="field">
          <label>说话风格</label>
          <input v-model="editorForm.speechStyle" />
        </div>
        <div class="field">
          <label>音色</label>
          <select v-model="editorForm.voice">
            <option v-for="voice in live.voiceOptions.value" :key="voice.id" :value="voice.id">
              {{ voice.name }}（{{ voice.id }}）
            </option>
          </select>
        </div>
        <div class="field">
          <label>知识库</label>
          <input v-model="editorForm.knowledgeTitle" placeholder="资料标题" style="margin-bottom:8px" />
          <input v-model="editorForm.knowledgeUri" placeholder="知识库 URI（可空）" style="margin-bottom:8px" />
          <textarea v-model="editorForm.knowledgeText" placeholder="知识库文本" />
        </div>
        <div class="field">
          <label><input v-model="editorForm.pinned" type="checkbox" /> 置顶</label>
        </div>
        <div class="modal-actions">
          <button class="btn" @click="editorVisible = false">取消</button>
          <button class="btn primary" style="width:auto;margin:0" @click="saveEditor">保存</button>
        </div>
      </div>
    </div>
    </Teleport>

    <Teleport to="body">
    <div v-if="chatContact" class="modal-mask" @click.self="chatContact = null">
      <div class="modal">
        <h3>与 {{ chatContact.name }} 文字聊天</h3>
        <div class="chat-box">
          <div v-for="msg in chatMessages" :key="msg.id" class="chat-msg" :class="msg.role">
            {{ msg.content }}
          </div>
          <div v-if="!chatMessages.length" class="empty">还没有聊天记录，发第一条消息吧</div>
        </div>
        <div class="text-input" style="margin-top:12px">
          <input v-model="chatDraft" class="input" placeholder="输入消息…" @keydown.enter="sendChat" />
          <button class="btn primary" style="width:auto;margin:0" :disabled="chatBusy || !chatDraft.trim()" @click="sendChat">
            {{ chatBusy ? '…' : '发送' }}
          </button>
        </div>
      </div>
    </div>
    </Teleport>
  </div>
</template>
