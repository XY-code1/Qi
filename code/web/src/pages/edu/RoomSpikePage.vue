<script setup lang="ts">
import { computed, reactive } from 'vue'
import { createClassroom } from '../../classroom/createClassroom'
import { POSE_CLASS, ROOM_POSES, type RoomPose } from '../../classroom/poses'

const scene = reactive(createClassroom({ pose: 'point_step', stepIndex: 1 }))

const teacherClass = computed(() => ['teacher', POSE_CLASS[scene.pose]].filter(Boolean).join(' '))
const boardBody = computed(() => scene.steps[scene.stepIndex]?.body || '')

function setPose(pose: RoomPose) {
  scene.fail = false
  scene.pose = pose
}
</script>

<template>
  <div class="shell room-shell" data-testid="CLS-SPIKE">
    <header class="hud">
      <div class="brand">
        <div class="brand-mark" />
        <div>
          启明老师
          <div class="brand-sub">S-ROOM-01 教室渲染 spike · 非产品入口</div>
        </div>
      </div>
      <div class="hud-right">
        <div class="status" :data-k="scene.fail ? 'fault' : 'ready'">
          <span class="dot" />{{ scene.fail ? '未就绪' : '教室就绪' }}
        </div>
      </div>
    </header>
    <nav class="rail">
      <a class="active">教室 spike</a>
      <router-link to="/s/home">首页</router-link>
    </nav>
    <section class="room-stage">
      <div v-if="scene.fail" class="room-fail" data-testid="CLS-ROOM-FAIL">
        <div class="panel" style="margin:0">
          <h1 class="page">教室暂时进不去</h1>
          <p class="sub">没有「直播中」。这不是循环片，也没有半身 overlay。</p>
          <div class="banner fault">ROOM_UNAVAILABLE · 教室场景未就绪</div>
          <button class="btn primary" type="button" style="margin-top:8px" @click="scene.fail = false">重试进画</button>
        </div>
      </div>
      <template v-else>
        <div class="chips-bar">
          <span class="chip-ph">摸底</span>
          <span class="chip-ph on">讲解</span>
          <span class="chip-ph">练习</span>
          <span class="chip-ph">再讲</span>
          <span class="forbidden-note">无 Agent 切换 · 同一张脸 · 无 overlay 完成态</span>
        </div>
        <div class="room" data-testid="CLS-ROOM">
          <div class="wall">
            <div class="chalkboard" data-testid="CLS-BOARD">
              <h2>板上步骤 · scriptStep {{ scene.stepIndex + 1 }}/{{ scene.steps.length }}</h2>
              <p
                v-for="(step, idx) in scene.steps"
                :key="step.id"
                class="bstep"
                :class="{ on: idx === scene.stepIndex, done: idx < scene.stepIndex }"
                :data-testid="idx === scene.stepIndex ? 'CLS-BOARD-ON' : undefined"
              >
                {{ idx + 1 }} {{ step.body }}
              </p>
            </div>
          </div>
          <div class="floor" />
          <div :class="teacherClass" data-testid="CLS-TEACHER" :aria-label="`老师姿态 ${scene.pose}`">
            <div class="t-head" />
            <div class="t-arm l" />
            <div class="t-torso" />
            <div class="t-arm r" />
            <div class="t-legs" />
          </div>
          <div class="podium" />
        </div>
        <div class="cc-dock">师 · {{ boardBody }}</div>
        <div class="pip">本地预览 · 可关</div>
      </template>
      <div class="deck">
        <button
          v-for="pose in ROOM_POSES"
          :key="pose"
          class="icon-btn"
          type="button"
          :data-testid="`auto.room.pose.${pose}`"
          :class="{ active: !scene.fail && scene.pose === pose }"
          @click="setPose(pose)"
        >
          {{ pose === 'face_student' ? '正面' : pose === 'turn_board' ? '转身' : pose === 'point_step' ? '指板' : '回头' }}
        </button>
        <button class="icon-btn hang" type="button" data-testid="auto.room.fail" @click="scene.fail = true">失败</button>
      </div>
    </section>
  </div>
</template>
