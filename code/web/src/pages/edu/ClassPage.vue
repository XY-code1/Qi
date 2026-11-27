<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  EduApiError,
  eduAdvance,
  eduAttachLive,
  eduEndLesson,
  eduGetBoard,
  eduGetClassroom,
  eduGetLesson,
  eduHangupLive,
  eduLessonHeartbeat,
  eduLessonTicket,
  eduMe,
  eduPostUtterance,
  type EduBoard,
  type EduClassroom,
  type EduLesson,
  type EduTalk,
} from '../../api/edu'
import { SPIKE_STEPS, type RoomPose } from '../../classroom/poses'
import { canEnterStudentUi, homeFor, isFullNav } from '../../auth/access'
import OpsRail from '../../components/OpsRail.vue'
import BargeDeck from '../../components/edu/BargeDeck.vue'
import ClassHud from '../../components/edu/ClassHud.vue'
import ClassroomStage from '../../components/edu/ClassroomStage.vue'
import DrillOverlay from '../../components/edu/DrillOverlay.vue'
import PhaseChips from '../../components/edu/PhaseChips.vue'
import { useLiveSession } from '../../composables/useLiveSession'
import type { LiveSession } from '../../types'

const PHASE_LABEL: Record<string, string> = {
  idle: '准备中',
  teaching: '讲解',
  practice: '练习',
  summary: '小结',
  reporting: '学情',
  ended: '已结束',
  failed: '无法上课',
}

const GRADE_LABEL: Record<string, string> = { '7': '七年级', '8': '八年级', '9': '九年级' }

const route = useRoute()
const router = useRouter()
const lesson = ref<EduLesson | null>(null)
const loadError = ref('')
const picked = ref('')
const insertText = ref('')
const submitting = ref(false)
const ending = ref(false)
const confirmEnd = ref(false)
const remoteVideo = ref<HTMLVideoElement | null>(null)
const localVideo = ref<HTMLVideoElement | null>(null)
const clock = ref('00:00')
const board = ref<EduBoard | null>(null)
const classroom = ref<EduClassroom | null>(null)
const dhFail = ref('')
const lastTalk = ref<EduTalk | null>(null)
const remoteHasVideo = ref(false)
let clockTimer = 0
let videoPoll = 0
let attached = false
let pendingLive: LiveSession | null = null

const BOARD_FIXTURE: EduBoard = {
  steps: SPIKE_STEPS.map(step => ({ id: step.id, seq: step.seq, body: step.body })),
  currentStepId: 'spike-s2',
  revealed: ['spike-s1', 'spike-s2'],
  currentBody: SPIKE_STEPS[1].body,
  empty: false,
  code: null,
}

const lessonId = computed(() => String(route.params.id || ''))
const visual = computed(() => String(route.query.visual || ''))
const fullNav = ref(false)

const VISUAL_FIXTURES: Record<string, EduLesson> = {
  class: {
    lessonId: 'visual-class',
    kind: 'student_lesson',
    subject: '数学',
    grade: '7',
    phase: 'teaching',
    status: 'in_progress',
    completion: null,
    liveSessionId: null,
    failReason: null,
    startedAt: Date.now() - 378000,
    endedAt: null,
    speak: '绝对值相加这一步，看板上第 ② 行，和我现在指的一样。',
    protected: false,
    offTopic: false,
    emptyQuestion: false,
    hint: null,
    explain: null,
    correct: null,
    question: null,
    attempts: 0,
    correctCount: 0,
  },
  drill: {
    lessonId: 'visual-drill',
    kind: 'student_lesson',
    subject: '数学',
    grade: '7',
    phase: 'practice',
    status: 'in_progress',
    completion: null,
    liveSessionId: null,
    failReason: null,
    startedAt: Date.now() - 550000,
    endedAt: null,
    speak: '请看这道题：(+7)+(-3) 等于多少？',
    protected: false,
    offTopic: false,
    emptyQuestion: false,
    hint: null,
    explain: null,
    correct: null,
    question: {
      id: 'q-r-07',
      stem: '(+7)+(-3) 等于多少？',
      choices: ['A. 10', 'B. 4', 'C. -10', 'D. -4'],
      qtype: 'choice',
    },
    attempts: 0,
    correctCount: 0,
  },
  lookback: {
    lessonId: 'visual-lookback',
    kind: 'student_lesson',
    subject: '数学',
    grade: '7',
    phase: 'teaching',
    status: 'in_progress',
    completion: null,
    liveSessionId: null,
    failReason: null,
    startedAt: Date.now() - 401000,
    endedAt: null,
    speak: '看我这边。这一行写完了，你能不能用自己的话说一遍？',
    protected: false,
    offTopic: false,
    emptyQuestion: false,
    hint: null,
    explain: null,
    correct: null,
    question: null,
    attempts: 0,
    correctCount: 0,
    classroom: true,
  },
  talk: {
    lessonId: 'visual-talk',
    kind: 'student_lesson',
    subject: '数学',
    grade: '7',
    phase: 'teaching',
    status: 'in_progress',
    completion: null,
    liveSessionId: null,
    failReason: null,
    startedAt: Date.now() - 422000,
    endedAt: null,
    speak: '绝对值就是到 0 的距离，|+3|=3。好，回到这一行。',
    protected: false,
    offTopic: false,
    emptyQuestion: false,
    hint: null,
    explain: null,
    correct: null,
    question: null,
    attempts: 0,
    correctCount: 0,
    classroom: true,
  },
  empty: {
    lessonId: 'visual-empty',
    kind: 'student_lesson',
    subject: '数学',
    grade: '7',
    phase: 'teaching',
    status: 'in_progress',
    completion: null,
    liveSessionId: null,
    failReason: null,
    startedAt: Date.now() - 64000,
    endedAt: null,
    speak: '板上这节还没备好字，我先把加法规则讲清楚。',
    protected: false,
    offTopic: false,
    emptyQuestion: false,
    hint: null,
    explain: null,
    correct: null,
    question: null,
    attempts: 0,
    correctCount: 0,
    classroom: true,
  },
  fail: {
    lessonId: 'visual-fail',
    kind: 'student_lesson',
    subject: '数学',
    grade: '7',
    phase: 'failed',
    status: 'failed',
    completion: 'unfinished',
    liveSessionId: null,
    failReason: 'DH_UPSTREAM_UNCONFIGURED',
    startedAt: Date.now(),
    endedAt: Date.now(),
    speak: '老师暂时无法上课',
    protected: false,
    offTopic: false,
    emptyQuestion: false,
    hint: null,
    explain: null,
    correct: null,
    question: null,
    attempts: 0,
    correctCount: 0,
  },
  safe: {
    lessonId: 'visual-safe',
    kind: 'student_lesson',
    subject: '数学',
    grade: '8',
    phase: 'teaching',
    status: 'in_progress',
    completion: null,
    liveSessionId: null,
    failReason: null,
    startedAt: Date.now(),
    endedAt: null,
    speak: '这个话题我们换一换，继续学一次函数。',
    protected: true,
    offTopic: false,
    emptyQuestion: false,
    hint: null,
    explain: null,
    correct: null,
    question: null,
    attempts: 0,
    correctCount: 0,
  },
}

const live = useLiveSession({
  transport: {
    signalTicket: () => eduLessonTicket(lessonId.value),
    heartbeat: (_sessionId, networkType) => eduLessonHeartbeat(lessonId.value, networkType),
    hangup: (_sessionId, reason) => eduHangupLive(lessonId.value, reason),
  },
})

const roomFailed = computed(() => {
  if (visual.value === 'fail') return true
  return Boolean(classroom.value && classroom.value.ready === false)
})
const roomReady = computed(() => !roomFailed.value && Boolean(classroom.value?.ready !== false))
const teacherPose = computed<RoomPose | string>(() => {
  if (visual.value === 'lookback' || visual.value === 'talk' || visual.value === 'empty' || visual.value === 'drill') {
    return 'lookback'
  }
  if (lastTalk.value?.replyMode === 'short_prereq' || lastTalk.value?.replyMode === 'ask_repeat') return 'lookback'
  return classroom.value?.pose || 'point_step'
})
const captionText = computed(() => {
  if (visual.value === 'talk') return '生 · 什么是绝对值？　师 · 绝对值就是到 0 的距离，|+3|=3。好，回到这一行。'
  return lesson.value?.speak || board.value?.currentBody || ''
})
const liveReady = computed(() => live.state.value === 'ready' && live.rtcReady.value)
const faceLive = computed(() => liveReady.value && remoteHasVideo.value)

function pollRemoteVideo() {
  remoteHasVideo.value = (remoteVideo.value?.videoWidth || 0) > 8
}
const subtitle = computed(() => {
  const row = lesson.value
  if (!row) return '课堂'
  const base = `${GRADE_LABEL[row.grade] || row.grade} · ${row.subject}`
  if (visual.value === 'talk' || lastTalk.value?.replyMode === 'short_prereq') return `${base} · 有理数加法 · 本课未换`
  if (visual.value === 'empty' || board.value?.empty) return `${base} · 本课板书未就绪`
  return base
})
const showSafe = computed(() => Boolean(lesson.value?.protected))
const listening = computed(() => visual.value === 'talk' || Boolean(lastTalk.value && lastTalk.value.replyMode !== 'answer_lesson'))
const talkFlag = computed(() => {
  if (visual.value === 'talk' || lastTalk.value?.replyMode === 'short_prereq') {
    return '分类 · 前置短答 · pathItem 仍是「有理数加法」· 不改掌握'
  }
  if (lastTalk.value?.replyMode === 'ask_repeat' || lastTalk.value?.code === 'TALK_CLASSIFY_LOW_CONF') {
    return '没听清，请再说一遍。还在本课，不改掌握。'
  }
  return ''
})
const insertEnabled = computed(() => {
  if (roomFailed.value) return false
  if (visual.value === 'class' || visual.value === 'fail' || visual.value === 'safe') return live.canInteract.value
  return Boolean(lesson.value)
})
const bargeEnabled = computed(() => live.canInteract.value || visual.value === 'talk')

function tickClock() {
  const started = lesson.value?.startedAt
  if (!started) {
    clock.value = '00:00'
    return
  }
  const sec = Math.max(0, Math.floor((Date.now() - started) / 1000))
  const mm = String(Math.floor(sec / 60)).padStart(2, '0')
  const ss = String(sec % 60).padStart(2, '0')
  clock.value = `${mm}:${ss}`
}

async function loadClassroom(id: string) {
  try {
    board.value = await eduGetBoard(id)
  } catch (err) {
    if (err instanceof EduApiError && err.code === 'ROOM_PARENT_FORBIDDEN') throw err
  }
  try {
    classroom.value = await eduGetClassroom(id, visual.value === 'lookback' ? '?visual=lookback' : visual.value === 'fail' ? '?sim=fail' : '')
  } catch (err) {
    if (err instanceof EduApiError && err.code === 'ROOM_UNAVAILABLE') {
      classroom.value = { ready: false, pose: 'face_student', failCode: 'ROOM_UNAVAILABLE', renderer: 'self-scene', live: false }
      return
    }
    throw err
  }
}

async function refresh() {
  lesson.value = await eduGetLesson(lessonId.value)
  tickClock()
  if (lesson.value?.lessonId) await loadClassroom(lesson.value.lessonId)
}

async function connectLive(session: LiveSession) {
  if (attached) return
  await nextTick()
  if (!remoteVideo.value) {
    pendingLive = session
    return
  }
  attached = true
  pendingLive = null
  await live.attach(session, remoteVideo.value, localVideo.value)
}

onMounted(async () => {
  try {
    let me: Awaited<ReturnType<typeof eduMe>> | null = null
    try {
      me = await eduMe()
      fullNav.value = isFullNav(me.role)
    } catch {
      fullNav.value = false
    }
    if (visual.value && VISUAL_FIXTURES[visual.value]) {
      lesson.value = VISUAL_FIXTURES[visual.value]
      board.value =
        visual.value === 'empty'
          ? { steps: [], currentStepId: null, revealed: [], currentBody: null, empty: true, code: 'BOARD_NO_SCRIPT' }
          : BOARD_FIXTURE
      classroom.value = {
        ready: visual.value !== 'fail',
        pose: ['lookback', 'talk', 'empty', 'drill'].includes(visual.value) ? 'lookback' : 'point_step',
        failCode: visual.value === 'fail' ? 'ROOM_UNAVAILABLE' : null,
        renderer: 'self-scene',
        live: false,
      }
      clockTimer = window.setInterval(tickClock, 1000)
      tickClock()
      if (visual.value === 'drill') picked.value = 'B. 4'
      if (visual.value === 'talk') {
        insertText.value = '什么是绝对值？'
        lastTalk.value = {
          label: 'prereq',
          replyMode: 'short_prereq',
          speak: '绝对值就是到 0 的距离，|+3|=3。好，回到这一行。',
          changedMastery: 0,
          changedPath: 0,
        }
      }
      return
    }
    if (!me) {
      await router.replace('/login')
      return
    }
    if (!canEnterStudentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    await refresh()
    clockTimer = window.setInterval(tickClock, 1000)
    const row = lesson.value
    if (!row || roomFailed.value) return
    try {
      const withLive = await eduAttachLive(row.lessonId)
      lesson.value = withLive
      if (withLive.live) await connectLive(withLive.live)
    } catch (err) {
      if (err instanceof EduApiError && err.code.startsWith('DH_')) {
        dhFail.value = err.message || '老师暂时无法上课'
        return
      }
      loadError.value = err instanceof EduApiError ? err.message : '课堂连接失败'
    }
  } catch {
    await router.replace('/login')
  }
})

onBeforeUnmount(() => {
  if (clockTimer) window.clearInterval(clockTimer)
  if (videoPoll) window.clearInterval(videoPoll)
})

watch(remoteVideo, async el => {
  if (el && pendingLive && !attached) await connectLive(pendingLive)
})

watch(liveReady, ok => {
  if (videoPoll) {
    window.clearInterval(videoPoll)
    videoPoll = 0
  }
  if (!ok) {
    remoteHasVideo.value = false
    return
  }
  pollRemoteVideo()
  videoPoll = window.setInterval(pollRemoteVideo, 280)
})

watch(
  () => live.transcripts.value.length,
  () => {
    const last = live.transcripts.value.filter(item => item.role !== 'system').at(-1)
    if (last?.role === 'assistant' && lesson.value) {
      lesson.value = { ...lesson.value, speak: last.text }
    }
  },
)

async function startPractice() {
  if (!lesson.value) return
  submitting.value = true
  try {
    lesson.value = await eduAdvance(lesson.value.lessonId, { type: 'start_practice' })
  } catch (err) {
    if (err instanceof EduApiError && err.code === 'ORCH_NO_QUESTION') {
      await refresh()
      return
    }
    loadError.value = err instanceof EduApiError ? err.message : '无法进入练习'
  } finally {
    submitting.value = false
  }
}

async function submitAnswer() {
  if (!lesson.value?.question || !picked.value) return
  submitting.value = true
  try {
    lesson.value = await eduAdvance(lesson.value.lessonId, {
      type: 'answer',
      questionId: lesson.value.question.id,
      value: picked.value,
    })
    picked.value = ''
  } catch (err) {
    loadError.value = err instanceof EduApiError ? err.message : '提交失败'
  } finally {
    submitting.value = false
  }
}

async function sendInsert() {
  const text = insertText.value.trim()
  if (!text || !lesson.value) return
  if (visual.value) {
    lastTalk.value = {
      label: 'prereq',
      replyMode: 'short_prereq',
      speak: '绝对值就是到 0 的距离，|+3|=3。好，回到这一行。',
      changedMastery: 0,
      changedPath: 0,
    }
    insertText.value = ''
    return
  }
  if (live.canInteract.value) live.sendText(text)
  try {
    const talk = await eduPostUtterance(lesson.value.lessonId, text)
    lastTalk.value = talk
    if (talk.lesson) lesson.value = talk.lesson
    else lesson.value = { ...lesson.value, speak: talk.speak }
    await loadClassroom(lesson.value.lessonId)
  } catch (err) {
    if (err instanceof EduApiError) loadError.value = err.message
  }
  insertText.value = ''
}

async function confirmHangup() {
  if (!lesson.value || ending.value) return
  ending.value = true
  try {
    await live.hangup().catch(() => undefined)
    await eduEndLesson(lesson.value.lessonId)
    await router.replace('/s/home')
  } finally {
    ending.value = false
    confirmEnd.value = false
  }
}

function dismissSafe() {
  if (lesson.value) lesson.value = { ...lesson.value, protected: false }
}
</script>

<template>
  <div class="shell room-shell">
    <ClassHud
      :subtitle="subtitle"
      :phase-label="PHASE_LABEL[lesson?.phase || 'idle'] || lesson?.phase || '准备中'"
      :live-ready="liveReady"
      :live-failed="live.state.value === 'failed'"
      :clock="clock"
      :room-ready="roomReady"
      :room-failed="roomFailed"
      :listening="listening"
    />
    <OpsRail v-if="fullNav" active="edu" />
    <nav v-else class="rail">
      <a class="active">教室</a>
      <router-link to="/s/home">首页</router-link>
    </nav>
    <section class="room-stage" data-testid="CLS-STAGE">
      <div v-if="roomFailed" class="room-fail" data-testid="CLS-ROOM-FAIL">
        <div class="panel" style="margin:0">
          <h1 class="page">教室暂时进不去</h1>
          <p class="sub">没有「直播中」。这不是循环片，也没有半身 overlay。</p>
          <div class="banner fault">ROOM_UNAVAILABLE · 教室场景未就绪</div>
          <router-link class="btn primary" to="/s/home" style="display:inline-block;text-decoration:none;margin-top:8px">返回今日任务</router-link>
        </div>
      </div>
      <template v-else>
        <PhaseChips :phase="lesson?.phase || 'teaching'" />
        <div v-if="talkFlag" class="talk-flag" data-testid="CLS-TALK-FLAG">{{ talkFlag }}</div>
        <ClassroomStage :pose="teacherPose" :board="board" :caption="captionText" :live-ready="faceLive">
          <video
            ref="remoteVideo"
            class="stage-video"
            autoplay
            playsinline
            muted
            @loadeddata="pollRemoteVideo"
            @resize="pollRemoteVideo"
          />
        </ClassroomStage>
        <div class="pip" v-show="lesson?.phase !== 'practice'">
          <video
            v-show="live.rtcReady.value"
            ref="localVideo"
            data-testid="CLS-LOCAL"
            autoplay
            playsinline
            muted
          />
          <span v-if="!live.rtcReady.value">本地预览 · 可关</span>
        </div>
        <div v-if="dhFail" class="banner fault" style="position:absolute;left:88px;top:52px;z-index:7;max-width:min(520px,46vw)">
          老师暂时无法上课。这不是循环片，也没有「正在直播」假态。
        </div>
      </template>

      <DrillOverlay
        v-if="!roomFailed && lesson?.phase === 'practice' && lesson.question"
        v-model:picked="picked"
        :question="lesson.question"
        :hint="lesson.hint"
        :explain="lesson.explain"
        :correct="lesson.correct"
        :submitting="submitting"
        @submit="submitAnswer"
      />
      <div v-else-if="lesson?.emptyQuestion" class="banner warn" data-testid="CLS-EMPTY-Q">
        本题库暂无练习题，不能写成已经练完。
      </div>

      <BargeDeck
        v-model:insert="insertText"
        :rtc-ready="live.rtcReady.value"
        :mic-enabled="live.micEnabled.value"
        :cam-enabled="live.cameraEnabled.value"
        :barge-enabled="bargeEnabled"
        :insert-enabled="insertEnabled"
        :show-drill="lesson?.phase === 'teaching' && !roomFailed"
        :submitting="submitting"
        @mic="live.setMicEnabled(!live.micEnabled.value)"
        @cam="live.setCameraEnabled(!live.cameraEnabled.value)"
        @barge="live.interrupt()"
        @submit="sendInsert"
        @drill="startPractice"
        @end="confirmEnd = true"
      />

      <div v-if="showSafe" class="modal" data-testid="CLS-SAFE-W3">
        <div class="box" data-testid="CLS-SAFE">
          <h2 style="margin:0 0 8px;color:var(--danger)">内容保护已开启</h2>
          <p class="hint">这个话题我们换一换。家长会在报告里看到「触发了内容保护」，不会出现大段原话。</p>
          <button class="btn primary" type="button" data-testid="CLS-SAFE-OK" @click="dismissSafe">回到学习</button>
        </div>
      </div>

      <div v-if="confirmEnd" class="modal">
        <div class="box">
          <h2 style="margin:0 0 8px">确认下课？</h2>
          <p class="hint">练习尚未完成会记为未完成，没有掌握结论。</p>
          <button class="btn primary" data-testid="CLS-END-OK" :disabled="ending" @click="confirmHangup">确认下课</button>
          <button class="btn" data-testid="CLS-END-CANCEL" style="margin-top:8px;width:100%" @click="confirmEnd = false">继续上课</button>
        </div>
      </div>
      <p v-if="loadError" class="err" style="position:absolute;bottom:88px;left:50%;transform:translateX(-50%)">{{ loadError }}</p>
    </section>
  </div>
</template>
