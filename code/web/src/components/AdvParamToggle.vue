<script setup lang="ts">
defineProps<{
  id: string
  title: string
  tooltip: string
  detail: string
  offSummary: string
  modelValue: boolean
}>()

defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()
</script>

<template>
  <div class="adv-toggle" :class="{ on: modelValue }">
    <label class="adv-toggle-head" :for="id">
      <input
        :id="id"
        type="checkbox"
        :checked="modelValue"
        @change="$emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
      />
      <span class="adv-toggle-title">{{ title }}</span>
      <span class="field-hint-tip" :title="tooltip" aria-hidden="true">ⓘ</span>
    </label>
    <p class="field-hint-detail">{{ detail }}</p>
    <p v-if="!modelValue" class="adv-toggle-off">{{ offSummary }}</p>
  </div>
</template>