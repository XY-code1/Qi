<script setup lang="ts">
import { computed, ref } from 'vue'
import type { useLiveSession } from '../composables/useLiveSession'
import { PRESET_AVATARS, type PresetAvatar } from '../config/presetAvatars'

const props = defineProps<{
  live: ReturnType<typeof useLiveSession>
  selectedId?: string
}>()

const emit = defineEmits<{
  (e: 'select', preset: PresetAvatar): void
  (e: 'quick-start', preset: PresetAvatar): void
}>()

const activeId = ref<string | null>(null)

const currentKey = computed(() => {
  if (activeId.value) return activeId.value
  const uri = props.live.form.imageUri
  const hit = PRESET_AVATARS.find(p => p.imageUri === uri)
  return hit?.id || null
})

function apply(preset: PresetAvatar, quick: boolean) {
  activeId.value = preset.id
  const form = props.live.form
  form.imageUri = preset.imageUri
  form.voice = preset.voice
  form.persona = preset.persona
  emit('select', preset)
  if (quick) emit('quick-start', preset)
}
</script>

<template>
  <section class="preset-section">
    <div class="preset-head">
      <h3 class="preset-title">快速开聊 · 官方风格预设</h3>
      <p class="hint preset-hint">点卡片载入形象/音色/人设；点「聊」则载入后走与「建立链路」相同路径。</p>
    </div>
    <div class="preset-grid">
      <article
        v-for="preset in PRESET_AVATARS"
        :key="preset.id"
        class="preset-card"
        :class="{ on: currentKey === preset.id }"
      >
        <button type="button" class="preset-thumb" @click="apply(preset, false)">
          <img :src="preset.imageUri" :alt="preset.name" />
        </button>
        <div class="preset-meta">
          <div class="card-title" style="font-size:13px">{{ preset.name }}</div>
          <div class="card-sub">{{ preset.tag }}</div>
        </div>
        <button
          type="button"
          class="btn small preset-chat"
          @click="apply(preset, true)"
        >
          聊
        </button>
      </article>
    </div>
  </section>
</template>