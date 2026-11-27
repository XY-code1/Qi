<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { useLiveSession } from '../composables/useLiveSession'
import type { BootstrapInfo } from '../api/client'
import AdvancedLiveParams from './AdvancedLiveParams.vue'
import AvatarUriField from './AvatarUriField.vue'
import PresetAvatarGallery from './PresetAvatarGallery.vue'
import CreateCharacterWizard from './CreateCharacterWizard.vue'
import FieldHint from './FieldHint.vue'
import { AVATAR_UPLOAD_TIPS } from '../config/presetAvatars'

const props = defineProps<{
  live: ReturnType<typeof useLiveSession>
  bootstrap: BootstrapInfo | null
}>()

const emit = defineEmits<{
  (e: 'go-voices'): void
  (e: 'start'): void
}>()

const live = computed(() => props.live)
const form = computed(() => props.live.form)
const advancedOpen = ref(false)
const advancedParams = ref<InstanceType<typeof AdvancedLiveParams> | null>(null)
const advancedError = ref('')
const wizardOpen = ref(false)
const memoryError = ref('')

onMounted(() => {
  void props.live.loadMemorySettings().catch(() => undefined)
})

async function toggleMemoryEnabled(enabled: boolean) {
  memoryError.value = ''
  try {
    await props.live.patchMemorySettings({ enabled })
  } catch (error: any) {
    memoryError.value = error?.message || '记忆开关更新失败'
  }
}

async function toggleMemoryAutoInject(autoInject: boolean) {
  memoryError.value = ''
  try {
    await props.live.patchMemorySettings({ autoInject })
  } catch (error: any) {
    memoryError.value = error?.message || '自动注入开关更新失败'
  }
}

function requestStart() {
  advancedError.value = ''
  const panel = advancedParams.value
  if (panel) {
    const message = panel.validate()
    if (message) {
      advancedError.value = message
      advancedOpen.value = true
      return
    }
    panel.commitToForm()
  } else {
    form.value.moderation = undefined
    form.value.extraMotion = undefined
    form.value.vad = undefined
    form.value.llm = undefined
  }
  emit('start')
}

const canStart = computed(() => Boolean(form.value.persona.trim() && form.value.imageUri) && live.value.canStart.value)
const inCall = computed(() => live.value.inCall.value)

const voiceGroups = computed(() => {
  const list = live.value.voiceOptions.value
  return {
    official: list.filter(v => v.source === 'official'),
    upstream: list.filter(v => v.source === 'upstream'),
    custom: list.filter(v => v.source === 'custom'),
    other: list.filter(v => v.source !== 'official' && v.source !== 'upstream' && v.source !== 'custom'),
  }
})
</script>

<template>
  <div>
    <template v-if="inCall">
      <h2>SESSION</h2>
      <p class="hint">
        信令{{ live.wsReady.value ? '已连接' : '未连接' }}
        <template v-if="live.session.value?.liveId"> · Live {{ live.session.value.liveId.slice(0, 8) }}…</template>
        <template v-if="form.voice"> · 音色 {{ form.voice }}</template>
      </p>
      <div v-if="live.state.value === 'ready'" class="oknote">控制链路就绪。装饰辉光只在画框，不覆盖视频像素。</div>
      <div v-if="live.errorText.value" class="fault">{{ live.errorText.value }}</div>
      <div class="card">
        <div class="card-title">链路 <span class="chip" :class="live.state.value === 'ready' ? 'ok' : 'warn'">{{ live.state.value.toUpperCase() }}</span></div>
        <div class="card-sub">heartbeat 25s · idle {{ form.idleTimeoutSeconds || 300 }}s</div>
      </div>
      <div class="card">
        <div class="card-title">人设摘要</div>
        <div class="card-sub">{{ form.persona.slice(0, 80) }}{{ form.persona.length > 80 ? '…' : '' }}</div>
      </div>
    </template>

    <template v-else>
      <div class="row" style="margin-bottom:8px;align-items:flex-end">
        <h2 style="margin:0">LINK SETUP</h2>
        <button type="button" class="btn small" style="margin-left:auto" @click="wizardOpen = true">＋ 创建数字人</button>
      </div>
      <PresetAvatarGallery :live="live" @quick-start="requestStart" />
      <p class="hint">知识库 URI、空闲超时、高级参数均在本抽屉。参考图 / 屏幕共享将在后续版本支持。</p>

      <div v-if="bootstrap && !bootstrap.providerConfigured" class="fault">
        上游 API Key 尚未配置：请打开
        <router-link to="/setup?tab=vidu">配置台直达</router-link>
        填写
        <code>{{ bootstrap.provider === 'vidu' ? 'VIDU_API_KEY' : 'CUSTOM_LIVE_API_KEY' }}</code>
        ，否则无法发起真实通话。
      </div>
      <div v-if="live.errorText.value" class="fault">{{ live.errorText.value }}</div>
      <div class="notice">无 GPU 不影响本产品。数字人渲染在云端。无公网则音色克隆不可用，官方音色仍可选。</div>

      <div class="field">
        <label>通话模式</label>
        <div class="seg">
          <button :class="{ on: form.callMode === 'audio' }" @click="form.callMode = 'audio'">语音</button>
          <button :class="{ on: form.callMode === 'video' }" @click="form.callMode = 'video'">视频</button>
        </div>
      </div>

      <div class="field">
        <FieldHint
          label="数字人形象"
          :detail="`上传压缩或粘贴公网 URL / data URL。${AVATAR_UPLOAD_TIPS.detail}`"
          :tooltip="AVATAR_UPLOAD_TIPS.tooltip"
        />
        <p class="upload-guide">
          <span class="chip ok">{{ AVATAR_UPLOAD_TIPS.goodLabel }}</span>
          <span class="chip warn">{{ AVATAR_UPLOAD_TIPS.badLabel }}</span>
        </p>
        <AvatarUriField
          :show-intro="false"
          :model-value="form.imageUri || ''"
          @update:model-value="form.imageUri = $event"
        />
      </div>

      <div class="field">
        <label>人设 Persona</label>
        <textarea v-model="form.persona" />
      </div>

      <div class="field">
        <label>音色 <a class="linkish" @click="emit('go-voices')">管理 →</a></label>
        <select v-model="form.voice">
          <optgroup v-if="voiceGroups.official.length" label="内置官方（免克隆）">
            <option v-for="voice in voiceGroups.official" :key="voice.id" :value="voice.id">
              {{ voice.name }}（{{ voice.id }}）
            </option>
          </optgroup>
          <optgroup v-if="voiceGroups.upstream.length" label="上游账号音色">
            <option v-for="voice in voiceGroups.upstream" :key="voice.id" :value="voice.id">
              {{ voice.name }}（{{ voice.id }}）
            </option>
          </optgroup>
          <optgroup v-if="voiceGroups.custom.length" label="我的克隆">
            <option v-for="voice in voiceGroups.custom" :key="voice.id" :value="voice.id">
              {{ voice.name }}（{{ voice.id }}）
            </option>
          </optgroup>
          <optgroup v-if="voiceGroups.other.length" label="其他">
            <option v-for="voice in voiceGroups.other" :key="voice.id" :value="voice.id">
              {{ voice.name }}（{{ voice.id }}）
            </option>
          </optgroup>
        </select>
      </div>

      <div class="field">
        <label>开场白指令</label>
        <input v-model="form.greetingInstruction" placeholder="接通后先说什么" />
      </div>

      <div class="field">
        <label>知识库</label>
        <input v-model="form.knowledgeTitle" placeholder="资料标题" style="margin-bottom:8px" />
        <input v-model="form.knowledgeUri" placeholder="知识库 URI（可空）" style="margin-bottom:8px" />
        <textarea v-model="form.knowledgeText" placeholder="粘贴知识库文本，最多 12000 字" />
      </div>

      <div class="field">
        <label>
          <span><input v-model="form.enableTranscription" type="checkbox" /> 实时转写字幕</span>
        </label>
      </div>

      <div class="field">
        <label>空闲超时 <span class="timer">{{ form.idleTimeoutSeconds || 300 }} s</span></label>
        <input v-model.number="form.idleTimeoutSeconds" type="range" min="10" max="7200" />
      </div>

      <button class="fold" type="button" @click="advancedOpen = !advancedOpen">
        {{ advancedOpen ? '▾' : '▸' }} 高级参数 moderation / vad / llm / extra_motion
      </button>
      <div v-if="advancedOpen" class="field">
        <AdvancedLiveParams ref="advancedParams" :form="form" />
      </div>
      <div v-if="advancedError" class="fault">{{ advancedError }}</div>

      <div class="field">
        <label>长期记忆</label>
        <label class="adv-toggle" :class="{ on: live.memoryEnabled.value }" style="display:block;margin-bottom:8px">
          <span class="adv-toggle-head">
            <input
              data-testid="tog-memory-enabled"
              type="checkbox"
              :checked="live.memoryEnabled.value"
              @change="toggleMemoryEnabled(($event.target as HTMLInputElement).checked)"
            />
            记忆功能总开关
          </span>
        </label>
        <label class="adv-toggle" :class="{ on: live.memoryAutoInject.value }" style="display:block">
          <span class="adv-toggle-head">
            <input
              data-testid="tog-memory-auto-inject"
              type="checkbox"
              :checked="live.memoryAutoInject.value"
              @change="toggleMemoryAutoInject(($event.target as HTMLInputElement).checked)"
            />
            自动注入记忆
          </span>
        </label>
        <p class="hint" style="margin-top:8px">关闭总开关=无痕：不记录、不摘要、不注入。自动注入在接通时写入人设。</p>
        <div v-if="memoryError" class="fault">{{ memoryError }}</div>
      </div>

      <button class="btn primary" :disabled="!canStart" @click="requestStart">
        {{ live.canStart.value ? '建立链路' : '通话进行中…' }}
      </button>

      <CreateCharacterWizard :live="live" :open="wizardOpen" @close="wizardOpen = false" />
    </template>
  </div>
</template>
