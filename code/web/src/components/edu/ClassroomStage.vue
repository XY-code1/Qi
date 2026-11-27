<script setup lang="ts">
import type { EduBoard } from '../../api/edu'
import type { RoomPose } from '../../classroom/poses'
import BoardLayer from './BoardLayer.vue'
import TeacherActor from './TeacherActor.vue'

defineProps<{
  pose: RoomPose | string
  board: EduBoard | null
  caption: string
  liveReady?: boolean
}>()
</script>

<template>
  <div class="room" data-testid="CLS-ROOM">
    <div class="wall">
      <BoardLayer
        :steps="board?.steps || []"
        :current-step-id="board?.currentStepId || null"
        :revealed="board?.revealed || []"
        :empty="Boolean(board?.empty)"
      />
    </div>
    <div class="floor" />
    <div class="desk-row" aria-hidden="true">
      <span /><span /><span /><span />
    </div>
    <div class="podium front" />
  </div>
  <div class="teacher-layer">
    <TeacherActor :pose="pose" :live-ready="liveReady">
      <slot />
    </TeacherActor>
  </div>
  <div class="cc-dock" data-testid="CLS-CAPTION">{{ caption.startsWith('生') || caption.startsWith('师') ? caption : `师 · ${caption}` }}</div>
</template>
