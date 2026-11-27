<script setup lang="ts">
const props = defineProps<{ phase: string }>()

const chips = [
  { id: 'diag', label: '摸底', phases: ['idle', 'diagnostic'] },
  { id: 'teach', label: '讲解', phases: ['teaching'] },
  { id: 'practice', label: '练习', phases: ['practice'] },
  { id: 'reteach', label: '再讲', phases: ['summary', 'reteach'] },
]
</script>

<template>
  <div class="chips-bar" data-testid="CLS-PHASE-CHIPS">
    <span
      v-for="chip in chips"
      :key="chip.id"
      class="chip-ph"
      :class="{ on: chip.phases.includes(props.phase) }"
      :data-testid="chip.phases.includes(props.phase) ? 'CLS-PHASE' : undefined"
    >
      {{ chip.label }}
    </span>
    <span class="forbidden-note">无 Agent 切换 · 同一张脸</span>
  </div>
</template>
