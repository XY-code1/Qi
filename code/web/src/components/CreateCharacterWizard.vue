<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { useLiveSession } from '../composables/useLiveSession'
import { api } from '../api/client'
import FieldHint from './FieldHint.vue'
import AvatarUriField from './AvatarUriField.vue'
import { AVATAR_UPLOAD_TIPS } from '../config/presetAvatars'

const props = defineProps<{
  live: ReturnType<typeof useLiveSession>
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'applied'): void
  (e: 'saved'): void
}>()

const live = computed(() => props.live)
const name = ref('')
const description = ref('')
const voice = ref('Tina')
const imageUri = ref('')
const busy = ref(false)
const errorText = ref('')

const voiceGroups = computed(() => {
  const list = live.value.voiceOptions.value
  return {
    official: list.filter(v => v.source === 'official'),
    upstream: list.filter(v => v.source === 'upstream'),
    custom: list.filter(v => v.source === 'custom'),
    other: list.filter(v => v.source !== 'official' && v.source !== 'upstream' && v.source !== 'custom'),
  }
})

function buildPersona() {
  const base = description.value.trim() || '你是一个友好的数字人，请自然地与用户实时互动。'
  const who = name.value.trim()
  if (!who) return base
  return `你是「${who}」。${base}`
}

function applyToCall() {
  errorText.value = ''
  if (!imageUri.value.trim()) {
    errorText.value = '请上传或粘贴数字人形象图'
    return
  }
  const form = live.value.form
  form.imageUri = imageUri.value.trim()
  form.voice = voice.value || 'Tina'
  form.persona = buildPersona()
  emit('applied')
  emit('close')
}

async function saveAndUse() {
  errorText.value = ''
  if (!name.value.trim()) {
    errorText.value = '请填写角色名称后再保存'
    return
  }
  if (!imageUri.value.trim()) {
    errorText.value = '请上传形象图'
    return
  }
  busy.value = true
  try {
    await api('/api/live/contacts', {
      method: 'POST',
      body: {
        name: name.value.trim(),
        relation: '我的数字人',
        persona: buildPersona(),
        voice: voice.value || 'Tina',
        avatarUri: imageUri.value.trim(),
        pinned: true,
      },
    })
    applyToCall()
    emit('saved')
  } catch (error: any) {
    errorText.value = error?.message || '保存失败'
  } finally {
    busy.value = false
  }
}

function resetWhenOpen() {
  if (!props.open) return
  name.value = ''
  description.value = ''
  voice.value = live.value.form.voice || 'Tina'
  imageUri.value = live.value.form.imageUri || ''
  errorText.value = ''
}

watch(() => props.open, resetWhenOpen)
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="modal-mask" @click.self="emit('close')">
      <div class="modal wizard-modal">
        <h3>创建专属数字人</h3>
        <p class="hint">对齐官方 Step2：一次填齐名称、描述、音色与形象，可仅存本地联系人或只用于本次通话。</p>

        <div class="field">
          <label>角色名称 *</label>
          <input v-model="name" placeholder="例：课程助教小雅" />
        </div>
        <div class="field">
          <FieldHint
            label="角色描述 / 人设"
            :detail="description.trim() ? '' : '留空则使用默认友好数字人人设'"
            tooltip="将合并进通话 persona，影响实时对话风格，最多约 5 万字（服务端截断）。"
          />
          <textarea v-model="description" placeholder="TA 的性格、身份、说话方式…" />
        </div>
        <div class="field">
          <label>音色</label>
          <select v-model="voice">
            <optgroup v-if="voiceGroups.official.length" label="内置官方">
              <option v-for="v in voiceGroups.official" :key="v.id" :value="v.id">{{ v.name }}</option>
            </optgroup>
            <optgroup v-if="voiceGroups.upstream.length" label="上游">
              <option v-for="v in voiceGroups.upstream" :key="v.id" :value="v.id">{{ v.name }}</option>
            </optgroup>
            <optgroup v-if="voiceGroups.custom.length" label="我的克隆">
              <option v-for="v in voiceGroups.custom" :key="v.id" :value="v.id">{{ v.name }}</option>
            </optgroup>
          </select>
        </div>
        <div class="field">
          <FieldHint
            :label="AVATAR_UPLOAD_TIPS.title"
            :detail="AVATAR_UPLOAD_TIPS.detail"
            :tooltip="AVATAR_UPLOAD_TIPS.tooltip"
          />
          <p class="upload-guide">
            <span class="chip ok">{{ AVATAR_UPLOAD_TIPS.goodLabel }}</span>
            <span class="chip warn">{{ AVATAR_UPLOAD_TIPS.badLabel }}</span>
          </p>
          <AvatarUriField v-model="imageUri" :show-intro="false" />
        </div>

        <div v-if="errorText" class="fault">{{ errorText }}</div>
        <div class="modal-actions wizard-actions">
          <button type="button" class="btn" @click="emit('close')">取消</button>
          <button type="button" class="btn" :disabled="busy" @click="applyToCall">仅用于本次通话</button>
          <button type="button" class="btn primary" style="width:auto;margin:0" :disabled="busy" @click="saveAndUse">
            保存到我的角色并通话
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>