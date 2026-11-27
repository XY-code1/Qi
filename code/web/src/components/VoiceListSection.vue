<script setup lang="ts">
import { computed } from 'vue'
import type { LiveVoiceOption } from '../types'

const props = defineProps<{
  title: string
  hint?: string
  voices: LiveVoiceOption[]
  selectedVoiceId?: string
  playingId: string | null
  emptyText?: string
}>()

const emit = defineEmits<{
  (e: 'use', id: string): void
  (e: 'preview', voice: LiveVoiceOption): void
}>()

const hasRows = computed(() => props.voices.length > 0)

function stateBadge(voice: LiveVoiceOption) {
  if (voice.state === 'processing') return { text: '克隆中', cls: 'warn' }
  if (voice.state === 'failed') return { text: '失败', cls: 'err' }
  if (voice.source === 'custom') return { text: '我的克隆', cls: 'ok' }
  if (voice.source === 'official') return { text: '内置', cls: 'ok' }
  return { text: voice.source || '上游', cls: '' }
}

function canUse(voice: LiveVoiceOption) {
  return voice.state !== 'processing' && voice.state !== 'failed'
}
</script>

<template>
  <section class="voice-section">
    <h3 class="voice-section-title">{{ title }}</h3>
    <p v-if="hint" class="hint voice-section-hint">{{ hint }}</p>
    <div v-if="!hasRows" class="empty voice-section-empty">{{ emptyText || '暂无音色' }}</div>
    <div v-for="voice in voices" :key="voice.id" class="card row voice-row">
      <div class="voice-main">
        <div class="card-title">
          {{ voice.name }}
          <span class="chip" :class="stateBadge(voice).cls">{{ stateBadge(voice).text }}</span>
        </div>
        <div class="card-sub">
          {{ voice.id }}<template v-if="voice.description"> · {{ voice.description }}</template>
          <template v-else-if="voice.language"> · {{ voice.language }}</template>
        </div>
        <div v-if="voice.cloneError" class="fault" style="margin-top:6px">{{ voice.cloneError }}</div>
      </div>
      <div class="actions voice-actions">
        <button
          type="button"
          class="btn small icon-play"
          :class="{ on: playingId === voice.id }"
          :disabled="!voice.demoAudio"
          :title="voice.demoAudio ? '试听音色示例' : '暂无试听音频'"
          @click="emit('preview', voice)"
        >
          {{ playingId === voice.id ? '停止' : '试听' }}
        </button>
        <button
          type="button"
          class="btn small"
          :disabled="!canUse(voice)"
          @click="emit('use', voice.id)"
        >
          {{ selectedVoiceId === voice.id ? '使用中' : '使用' }}
        </button>
      </div>
    </div>
  </section>
</template>