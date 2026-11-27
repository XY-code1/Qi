<script setup lang="ts">
defineProps<{
  steps: Array<{ id: string; seq: number; body: string }>
  currentStepId: string | null
  revealed: string[]
  empty?: boolean
}>()
</script>

<template>
  <div class="chalkboard" data-testid="CLS-BOARD">
    <h2>
      <template v-if="empty">黑板</template>
      <template v-else>
        板上步骤
        <template v-if="steps.length"> · scriptStep {{ (steps.findIndex(s => s.id === currentStepId) + 1) || 1 }}/{{ steps.length }}</template>
      </template>
    </h2>
    <p v-if="empty" class="board-empty" data-testid="CLS-BOARD-EMPTY">本课板书脚本未就绪，先口讲。不会在半身视频上盖公式冒充已写。</p>
    <p
      v-for="step in steps"
      :key="step.id"
      class="bstep"
      :class="{
        on: step.id === currentStepId,
        done: revealed.includes(step.id) && step.id !== currentStepId,
      }"
      :data-testid="step.id === currentStepId ? 'CLS-BOARD-ON' : undefined"
    >
      {{ step.seq }} {{ step.body }}
    </p>
  </div>
</template>
