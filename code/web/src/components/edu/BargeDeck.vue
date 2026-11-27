<script setup lang="ts">
const insert = defineModel<string>('insert', { default: '' })

defineProps<{
  rtcReady: boolean
  micEnabled: boolean
  camEnabled: boolean
  bargeEnabled: boolean
  insertEnabled: boolean
  showDrill: boolean
  submitting: boolean
}>()

const emit = defineEmits<{
  mic: []
  cam: []
  barge: []
  submit: []
  drill: []
  end: []
}>()

function onEnter() {
  if (!insert.value.trim()) return
  emit('submit')
}
</script>

<template>
  <div class="deck">
    <div class="wave" :class="{ idle: !micEnabled || !rtcReady }">
      <i /><i /><i /><i /><i />
    </div>
    <button
      class="icon-btn"
      data-testid="CLS-MIC"
      type="button"
      :class="{ off: !micEnabled }"
      :disabled="!rtcReady"
      @click="emit('mic')"
    >
      MIC
    </button>
    <button
      class="icon-btn"
      data-testid="CLS-CAM"
      type="button"
      :class="{ off: !camEnabled }"
      :disabled="!rtcReady"
      @click="emit('cam')"
    >
      CAM
    </button>
    <span data-testid="CLS-BARGE">
      <button
        class="icon-btn"
        data-testid="CLS-INT"
        type="button"
        :disabled="!bargeEnabled"
        @click="emit('barge')"
      >
        INT
      </button>
    </span>
    <div data-testid="CLS-INSERT-W3" class="insert-wrap">
      <input
        v-model="insert"
        data-testid="CLS-INSERT"
        :disabled="!insertEnabled"
        placeholder="插话，老师停下来听"
        @keydown.enter="onEnter"
      />
    </div>
    <button
      v-if="showDrill"
      class="icon-btn go"
      data-testid="CLS-DRILL"
      type="button"
      :disabled="submitting"
      @click="emit('drill')"
    >
      练
    </button>
    <button class="icon-btn hang" data-testid="CLS-END" type="button" @click="emit('end')">下课</button>
  </div>
</template>
