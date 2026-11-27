<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { eduMe } from '../../api/edu'
import { isFullNav } from '../../auth/access'
import OpsRail from '../OpsRail.vue'

const props = defineProps<{
  subtitle: string
  pill?: string
  brand?: string
  rail?: 'edu' | 'parent'
}>()

const owner = ref(false)

onMounted(async () => {
  try {
    owner.value = isFullNav((await eduMe()).role)
  } catch {
    owner.value = false
  }
})
</script>

<template>
  <div :class="owner ? 'ed-shell ed-with-rail' : 'ed-shell'">
    <header class="hud">
      <div class="brand">
        <div class="brand-mark" />
        <div>
          {{ brand || '启明老师' }}
          <div class="brand-sub">{{ subtitle }}</div>
        </div>
      </div>
      <span v-if="pill" class="role-pill">{{ pill }}</span>
      <div v-if="$slots['hud-right']" class="hud-right">
        <slot name="hud-right" />
      </div>
    </header>
    <OpsRail v-if="owner" :active="props.rail || 'edu'" />
    <slot />
  </div>
</template>
