<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { useLiveSession } from '../composables/useLiveSession'
import { useVoicePreview } from '../composables/useVoicePreview'
import { api } from '../api/client'
import { prepareVoiceCloneAudio, VOICE_CLONE_MAX_SECONDS, VOICE_CLONE_MIN_SECONDS } from '../utils/media'
import VoiceListSection from './VoiceListSection.vue'

const props = defineProps<{
  live: ReturnType<typeof useLiveSession>
  cloneEnabled: boolean
}>()

const live = computed(() => props.live)
const { playingId, previewError, toggle, stop } = useVoicePreview()

const voiceId = ref('')
const referenceText = ref('')
const pickedFile = ref<File | null>(null)
const pickedPreviewUrl = ref('')
const busy = ref(false)
const statusText = ref('')
const errorText = ref('')

const officialVoices = computed(() => live.value.voiceOptions.value.filter(v => v.source === 'official'))
const upstreamVoices = computed(() => live.value.voiceOptions.value.filter(v => v.source === 'upstream'))
const myVoices = computed(() => live.value.voiceOptions.value.filter(v => v.source === 'custom'))

onMounted(() => {
  void live.value.loadVoiceOptions()
})

onBeforeUnmount(() => {
  if (pickedPreviewUrl.value) URL.revokeObjectURL(pickedPreviewUrl.value)
})

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] || null
  if (pickedPreviewUrl.value) URL.revokeObjectURL(pickedPreviewUrl.value)
  pickedPreviewUrl.value = ''
  pickedFile.value = file
  errorText.value = ''
  statusText.value = file ? `已选择：${file.name}` : ''
  if (file) pickedPreviewUrl.value = URL.createObjectURL(file)
}

function previewPickedFile() {
  if (!pickedPreviewUrl.value) {
    previewError.value = '请先选择参考音频'
    return
  }
  toggle('__picked_ref__', pickedPreviewUrl.value)
}

function previewVoice(voice: { id: string; demoAudio?: string }) {
  toggle(voice.id, voice.demoAudio)
}

function useVoice(id: string) {
  live.value.form.voice = id
}

async function submitClone() {
  errorText.value = ''
  statusText.value = ''
  if (!props.cloneEnabled) {
    errorText.value =
      '克隆提交未开启：请打开 /setup?tab=public 填写 PUBLIC_BASE_URL（公网或穿透地址），保存后立即生效。选文件与试听不受影响。'
    return
  }
  const id = voiceId.value.trim()
  if (!/^[A-Za-z0-9_]{1,64}$/.test(id)) {
    errorText.value = '声音 ID 需为 1 到 64 位，仅允许英文字母、数字和下划线'
    return
  }
  if (!pickedFile.value) {
    errorText.value = '请选择参考音频（10~60 秒、清晰人声效果最佳）'
    return
  }
  busy.value = true
  try {
    statusText.value = '正在转换音频为标准 WAV…'
    const prepared = await prepareVoiceCloneAudio(pickedFile.value)
    const duration = prepared.duration
    if (duration > 0 && (duration < VOICE_CLONE_MIN_SECONDS || duration > VOICE_CLONE_MAX_SECONDS)) {
      errorText.value = `参考音频时长须在 ${VOICE_CLONE_MIN_SECONDS}–${VOICE_CLONE_MAX_SECONDS} 秒之间（当前约 ${duration.toFixed(1)} 秒）`
      statusText.value = ''
      busy.value = false
      return
    }
    statusText.value = '正在上传参考音频…'
    const buffer = await prepared.file.arrayBuffer()
    const uploaded = await api<{ url: string }>('/api/upload/audio', {
      method: 'POST',
      rawBody: buffer,
      contentType: prepared.file.type || 'audio/wav',
    })
    statusText.value = '正在提交音色克隆（约需 1~3 分钟）…'
    await live.value.cloneVoice({ audioUrl: uploaded.url, voice: id, text: referenceText.value.trim() || undefined })
    statusText.value = `克隆完成，已切换到音色「${id}」`
    pickedFile.value = null
    referenceText.value = ''
    voiceId.value = ''
    if (pickedPreviewUrl.value) URL.revokeObjectURL(pickedPreviewUrl.value)
    pickedPreviewUrl.value = ''
    stop()
  } catch (error: any) {
    errorText.value = error?.message || '音色克隆失败'
    statusText.value = ''
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <h2>VOICES</h2>
    <p class="hint">内置音色<strong>无需克隆</strong>，点「使用」即可通话；上传音频仅用于「克隆专属音色」。</p>
    <div v-if="!cloneEnabled" class="notice">
      <strong>提交克隆</strong>需配置 <code>PUBLIC_BASE_URL</code>（上游要能访问你上传的音频 URL）。
      打开
      <router-link to="/setup?tab=public">配置台直达</router-link>
      填写后立即生效，无需重启。
      你仍可<strong>选择参考音频、试听</strong>；内置官方音色无需克隆即可通话。
    </div>
    <div v-if="previewError" class="fault" style="margin-bottom:10px">{{ previewError }}</div>

    <VoiceListSection
      title="内置官方音色（即选即用）"
      hint="6 个预设声线，默认 Tina。有上游试听地址时可直接播放。"
      :voices="officialVoices"
      :selected-voice-id="live.form.voice"
      :playing-id="playingId"
      empty-text="官方音色加载中…"
      @use="useVoice"
      @preview="previewVoice"
    />

    <VoiceListSection
      v-if="upstreamVoices.length"
      title="账号上游音色"
      hint="来自 Vidu 账户，已激活可直接使用。"
      :voices="upstreamVoices"
      :selected-voice-id="live.form.voice"
      :playing-id="playingId"
      @use="useVoice"
      @preview="previewVoice"
    />

    <VoiceListSection
      v-if="myVoices.length"
      title="我的克隆音色"
      hint="克隆完成后可试听 demo 或参考音频；克隆中不可用于通话。"
      :voices="myVoices"
      :selected-voice-id="live.form.voice"
      :playing-id="playingId"
      @use="useVoice"
      @preview="previewVoice"
    />

    <div class="card voice-clone-card">
      <div class="card-title">上传参考音频 · 克隆专属音色</div>
      <p class="card-sub" style="margin-top:6px">
        需 10–60 秒清晰人声；提交后上游处理约 1–3 分钟。上传≠直接当通话音色，须等克隆成功。
      </p>
      <div class="field" style="margin-top:10px">
        <label>声音 ID</label>
        <input v-model="voiceId" placeholder="my_voice_01" />
      </div>
      <div class="field">
        <label>参考音频 <span>{{ VOICE_CLONE_MIN_SECONDS }}–{{ VOICE_CLONE_MAX_SECONDS }} 秒</span></label>
        <div class="row" style="gap:8px">
          <label class="btn file-pick-btn">
            {{ pickedFile ? `已选择：${pickedFile.name}` : '选择音频（转 16k 单声道 WAV）' }}
            <input
              type="file"
              class="file-pick-input"
              accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.flac,.amr,.3gp"
              @change="pickFile"
            />
          </label>
          <button
            type="button"
            class="btn small icon-play"
            :class="{ on: playingId === '__picked_ref__' }"
            :disabled="!pickedPreviewUrl"
            title="试听已选参考音频"
            @click="previewPickedFile"
          >
            {{ playingId === '__picked_ref__' ? '停止' : '试听' }}
          </button>
        </div>
      </div>
      <div class="field">
        <label>参考文本</label>
        <textarea v-model="referenceText" placeholder="音频里说的话（可选，有助于克隆质量）" />
      </div>
      <button
        class="btn primary"
        type="button"
        :disabled="busy"
        :title="!cloneEnabled ? '需先在配置台填写 PUBLIC_BASE_URL' : undefined"
        @click="submitClone"
      >
        {{ busy ? '处理中…' : cloneEnabled ? '开始克隆' : '开始克隆（需先配置公网地址）' }}
      </button>
      <div v-if="statusText" class="oknote" style="margin-top:8px">{{ statusText }}</div>
      <div v-if="errorText" class="fault" style="margin-top:8px">{{ errorText }}</div>
    </div>
  </div>
</template>