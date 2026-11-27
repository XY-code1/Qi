<script setup lang="ts">
import { computed } from 'vue'
import { POSE_CLASS, type RoomPose } from '../../classroom/poses'

const props = defineProps<{
  pose: RoomPose | string
  liveReady?: boolean
}>()

const cls = computed(() =>
  ['teacher', 'dh', props.liveReady ? 'on-air' : 'wait', POSE_CLASS[props.pose as RoomPose] || '']
    .filter(Boolean)
    .join(' '),
)
</script>

<template>
  <div :class="cls" data-testid="CLS-TEACHER" :aria-label="`老师姿态 ${pose}`">
    <div class="face">
      <img v-show="!liveReady" class="teacher-still" src="/teacher-qiming.jpg" alt="启明老师" />
      <slot />
    </div>
  </div>
</template>
