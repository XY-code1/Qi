<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    detail?: string
    tooltip: string
    mono?: boolean
    /** 与复选框同排时只显示标题+ⓘ，说明用 detailBelow 另起一行 */
    compact?: boolean
  }>(),
  { compact: false },
)
</script>

<template>
  <div class="field-hint">
    <div class="field-hint-head">
      <span class="field-hint-label" :class="{ mono }" :title="tooltip">{{ label }}</span>
      <span class="field-hint-tip" :title="tooltip" aria-hidden="true">ⓘ</span>
    </div>
    <p v-if="detail && !compact" class="field-hint-detail">{{ detail }}</p>
  </div>
</template>