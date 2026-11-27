<script setup lang="ts">
defineProps<{
  subtitle: string
  phaseLabel: string
  liveReady: boolean
  liveFailed: boolean
  clock: string
  roomReady?: boolean
  roomFailed?: boolean
  listening?: boolean
}>()
</script>

<template>
  <header class="hud">
    <div class="brand">
      <div class="brand-mark" />
      <div>
        启明老师
        <div class="brand-sub">{{ subtitle }}</div>
      </div>
    </div>
    <div class="hud-right">
      <div v-if="roomFailed" class="status" data-k="fault">
        <span class="dot" />未就绪
      </div>
      <div v-else-if="listening" class="status" data-k="think">
        <span class="dot" />在听
      </div>
      <div v-else-if="roomReady" class="status" data-k="ready">
        <span class="dot" />教室就绪
      </div>
      <div v-else-if="liveReady" class="status" data-k="ready">
        <span class="dot" />LIVE
      </div>
      <div v-else-if="liveFailed" class="status" data-k="fault">
        <span class="dot" />FAILED
      </div>
      <div class="timer">{{ clock }}</div>
    </div>
  </header>
</template>
