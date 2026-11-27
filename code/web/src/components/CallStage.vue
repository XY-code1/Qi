<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { useLiveSession } from '../composables/useLiveSession'

const props = defineProps<{
  live: ReturnType<typeof useLiveSession>
}>()

const emit = defineEmits<{ (e: 'start'): void }>()

const live = computed(() => props.live)
const remoteVideo = ref<HTMLVideoElement | null>(null)
const localVideo = ref<HTMLVideoElement | null>(null)
const chatLog = ref<HTMLElement | null>(null)
const textDraft = ref('')

const isVideo = computed(() => props.live.form.callMode === 'video')
const inStream = computed(() => props.live.rtcReady.value && isVideo.value)
const threadItems = computed(() => props.live.transcripts.value)
const peerInitial = computed(() => {
  const voice = props.live.form.voice || '数'
  return voice.trim().slice(0, 1) || '数'
})

watch(
  () => props.live.transcripts.value.length,
  async () => {
    await nextTick()
    const box = chatLog.value
    if (box) box.scrollTop = box.scrollHeight
  },
)

function formatClock(at: number) {
  const date = new Date(at)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

async function startCall() {
  await props.live.start(remoteVideo.value, localVideo.value)
}

async function toggleMic() {
  try {
    await props.live.setMicEnabled(!props.live.micEnabled.value)
  } catch {
    // 错误已写入 errorText 与转写
  }
}

async function toggleCamera() {
  try {
    await props.live.setCameraEnabled(!props.live.cameraEnabled.value)
  } catch {
    // 错误已写入 errorText 与转写
  }
}

function sendText() {
  const content = textDraft.value.trim()
  if (!content) return
  props.live.sendText(content)
  textDraft.value = ''
}

defineExpose({ startCall })
</script>

<template>
  <section class="stage" :class="{ 'stage-split': isVideo }">
    <div class="particles"><span /><span /><span /><span /></div>

    <div v-show="isVideo" class="frame frame-portrait">
      <div class="corner-tr" />
      <div class="corner-bl" />
      <div class="face">
        <video
          ref="remoteVideo"
          class="stage-video"
          :style="{ opacity: inStream ? 1 : 0 }"
          autoplay
          playsinline
        />
        <span v-if="!inStream" class="face-placeholder">
          {{ live.state.value === 'failed' ? 'NO STREAM' : 'RTC VIDEO WAITING' }}
        </span>
      </div>
      <div class="local-cam" :style="{ display: isVideo && live.rtcReady.value ? 'block' : 'none' }">
        <video ref="localVideo" autoplay playsinline muted />
      </div>
    </div>

    <div class="thread-pane" :class="{ 'thread-side': isVideo }">
      <div class="thread-log" ref="chatLog">
        <template v-if="threadItems.length">
          <template v-for="item in threadItems" :key="item.id">
            <div v-if="item.role === 'system'" class="bubble-sys">{{ item.text }}</div>
            <div v-else class="bubble-row" :class="{ me: item.role === 'user' }">
              <div class="chat-ava" :class="{ me: item.role === 'user' }">
                {{ item.role === 'user' ? '我' : peerInitial }}
              </div>
              <div>
                <div class="bubble">{{ item.text }}</div>
                <div class="bubble-time">{{ formatClock(item.at) }}</div>
              </div>
            </div>
          </template>
        </template>
        <div v-else class="thread-empty">
          <template v-if="isVideo">
            形象在左侧完整显示<br />
            她说的、你说的，都会像微信一样出现在这里
          </template>
          <template v-else>
            语音模式不显示形象图<br />
            {{ live.form.enableTranscription === false
              ? '已关闭实时转写。你仍可用底部输入让数字人念出文字。'
              : '接通后，双方说话内容会像微信一样出现在这里' }}
          </template>
        </div>
      </div>
    </div>

    <div class="deck">
      <div class="wave" :class="{ idle: !live.micEnabled.value || !live.inCall.value }">
        <i /><i /><i /><i /><i />
      </div>
      <button
        class="icon-btn"
        :class="{ off: !live.micEnabled.value }"
        :disabled="!live.rtcReady.value"
        title="麦克风"
        @click="toggleMic"
      >MIC</button>
      <button
        v-if="isVideo"
        class="icon-btn"
        :class="{ off: !live.cameraEnabled.value }"
        :disabled="!live.rtcReady.value"
        title="摄像头"
        @click="toggleCamera"
      >CAM</button>
      <button
        class="icon-btn"
        :disabled="!live.canInteract.value"
        title="打断（信令 type=7）"
        @click="live.interrupt()"
      >INT</button>
      <button
        class="icon-btn mem"
        data-testid="btn-mem"
        title="注入上次记忆"
        :disabled="!(live.inCall.value || live.canStart.value)"
        @click="live.requestInjectMemory()"
      >MEM</button>
      <button
        class="icon-btn deck-soon"
        disabled
        title="通话中发送参考图（换装/换背景）— Wave B，待上游 API 确认后开放"
      >REF</button>
      <button
        class="icon-btn deck-soon"
        disabled
        title="屏幕共享 — Wave B，待上游 API 确认后开放"
      >SCR</button>
      <input
        v-model="textDraft"
        :disabled="!live.canInteract.value"
        placeholder="向数字人发送文字（由 TA 念出）"
        @keydown.enter="sendText"
      />
      <button
        v-if="live.inCall.value"
        class="icon-btn hang"
        title="挂断"
        @click="live.hangup()"
      >END</button>
      <button
        v-else
        class="icon-btn go"
        title="与抽屉主按钮同一路径"
        :disabled="!live.canStart.value"
        @click="emit('start')"
      >GO</button>
    </div>
    <div
      v-if="live.memoryToast.value"
      class="hud-toast"
      data-toast="memory"
      data-testid="toast-memory"
    >{{ live.memoryToast.value }}</div>
  </section>
</template>
