<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  EduApiError,
  eduConsultHeartbeat,
  eduConsultTicket,
  eduGetConsult,
  eduHangupConsult,
  eduMe,
  type EduConsult,
} from '../../api/edu'
import { canEnterParentUi, homeFor } from '../../auth/access'
import { useLiveSession } from '../../composables/useLiveSession'
import type { LiveSession } from '../../types'

const route = useRoute()
const router = useRouter()
const consult = ref<EduConsult | null>(null)
const remoteVideo = ref<HTMLVideoElement | null>(null)
const localVideo = ref<HTMLVideoElement | null>(null)
const chatLog = ref<HTMLElement | null>(null)
const insertText = ref('')
let attached = false

const consultId = computed(() => String(route.params.id || ''))
const visual = computed(() => String(route.query.visual || ''))

const live = useLiveSession({
  transport: {
    signalTicket: () => eduConsultTicket(consultId.value),
    heartbeat: (_sid, networkType) => eduConsultHeartbeat(consultId.value, networkType),
    hangup: (_sid, reason) => eduHangupConsult(consultId.value, reason),
  },
})

const failed = computed(() => {
  if (visual.value === 'fail' || consultId.value === 'fail') return true
  const row = consult.value
  return Boolean(row && (row.status === 'failed' || row.failReason))
})
const liveReady = computed(() => live.state.value === 'ready' && live.rtcReady.value)

onMounted(async () => {
  if (visual.value === 'ask') {
    consult.value = {
      consultId: 'visual-ask',
      kind: 'parent_consult',
      liveSessionId: null,
      status: 'in_progress',
      failReason: null,
      startedAt: Date.now(),
      endedAt: null,
      speak: '根据最新报告：数学一次函数，练习 2/3，薄弱点是斜率正负。没有编造学校排名。',
    }
    return
  }
  if (visual.value === 'fail' || consultId.value === 'fail') return
  try {
    const me = await eduMe()
    if (!canEnterParentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    consult.value = await eduGetConsult(consultId.value)
    if (failed.value || !consult.value.liveSessionId) return
    if (consult.value.live) {
      attached = true
      await nextTick()
      await live.attach(consult.value.live as LiveSession, remoteVideo.value, localVideo.value)
    }
  } catch {
    await router.replace('/p/reports')
  }
})

onBeforeUnmount(() => {
  void live.hangup().catch(() => undefined)
})

watch(
  () => live.transcripts.value.length,
  async () => {
    await nextTick()
    if (chatLog.value) chatLog.value.scrollTop = chatLog.value.scrollHeight
  },
)

async function hangup() {
  if (consultId.value && consultId.value !== 'fail' && consultId.value !== 'visual-ask') {
    await live.hangup().catch(() => undefined)
    await eduHangupConsult(consultId.value, 'user_end').catch(() => undefined)
  }
  await router.replace('/p/reports')
}

function sendInsert() {
  const text = insertText.value.trim()
  if (!text || !live.canInteract.value) return
  live.sendText(text)
  insertText.value = ''
}
</script>

<template>
  <div v-if="failed" class="ed-shell">
    <header class="hud">
      <div class="brand">
        <div class="brand-mark" />
        <div>启明老师<div class="brand-sub">PARENT</div></div>
      </div>
    </header>
    <div class="ed-main" style="max-width:640px">
      <div class="banner fault" data-testid="PCALL-STAGE">老师暂时无法接通。这不是循环片。</div>
      <p data-testid="KEY-HINT">请检查服务是否已配置。学生页不会出现密钥输入框。</p>
      <router-link class="btn" data-testid="PCALL-BACK" to="/p/reports">返回报告台</router-link>
    </div>
  </div>

  <div v-else class="shell edu-class">
    <header class="hud">
      <div class="brand">
        <div class="brand-mark" />
        <div>启明老师<div class="brand-sub">家长咨询 · 独立 Live</div></div>
      </div>
      <div class="hud-right">
        <div v-if="liveReady" class="status" data-k="ready"><span class="dot" />CONSULT</div>
        <button class="linkish" type="button" data-testid="PCALL-END" @click="hangup">挂断返回</button>
      </div>
    </header>
    <nav class="rail">
      <router-link to="/p/reports">报告</router-link>
      <a class="active">问老师</a>
    </nav>
    <section class="stage stage-split">
      <div class="frame frame-portrait" data-testid="PCALL-STAGE">
        <div class="face">
          <video
            ref="remoteVideo"
            class="stage-video"
            :style="{ opacity: liveReady ? 1 : 0 }"
            autoplay
            playsinline
          />
          <span v-if="!liveReady" class="face-placeholder">家校教师 · 等待真 Live</span>
        </div>
        <video ref="localVideo" class="local-cam" muted autoplay playsinline style="display:none" />
      </div>
      <div class="thread-pane thread-side">
        <div class="thread-log" ref="chatLog">
          <div v-if="consult?.speak && !consult?.speak.includes('还没有上课记录')" class="bubble-row">
            <div class="chat-ava">师</div>
            <div><div class="bubble">{{ consult.speak }}</div></div>
          </div>
          <div v-else-if="consult?.speak" class="bubble-row" data-testid="PCALL-NODATA">
            <div class="chat-ava">师</div>
            <div><div class="bubble">{{ consult.speak }}</div></div>
          </div>
          <div
            v-for="item in live.transcripts.value.filter(t => t.role !== 'system')"
            :key="item.id"
            class="bubble-row"
            :class="{ me: item.role === 'user' }"
          >
            <div class="chat-ava" :class="{ me: item.role === 'user' }">{{ item.role === 'user' ? '家' : '师' }}</div>
            <div><div class="bubble">{{ item.text }}</div></div>
          </div>
        </div>
      </div>
      <div class="deck">
        <input
          data-testid="PCALL-ASK"
          v-model="insertText"
          :disabled="!live.canInteract.value"
          placeholder="向老师提问"
          @keydown.enter="sendInsert"
        />
        <button class="icon-btn hang" data-testid="PCALL-END" @click="hangup">挂断</button>
      </div>
    </section>
  </div>
</template>
