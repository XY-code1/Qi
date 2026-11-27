<script setup lang="ts">
import { reactive, watch } from 'vue'
import {
  advancedFieldMeta,
  defaultAdvancedLiveParams,
  type AdvancedLiveParamsState,
  applyAdvancedPayloadToForm,
  validateAndBuildAdvancedPayload,
} from '../config/liveAdvancedFields'
import type { LiveCreateSessionInput } from '../types'
import FieldHint from './FieldHint.vue'
import AdvParamToggle from './AdvParamToggle.vue'

const props = defineProps<{
  form: LiveCreateSessionInput
}>()

const state = reactive<AdvancedLiveParamsState>(defaultAdvancedLiveParams())

watch(
  () => state.moderationMode,
  (mode) => {
    if (mode !== 'disabled') state.extraMotion = false
  },
)

function commitToForm() {
  applyAdvancedPayloadToForm(props.form, state)
}

function validate(): string | null {
  try {
    validateAndBuildAdvancedPayload(state)
    return null
  } catch (error: any) {
    return error?.message || '高级参数校验失败'
  }
}

defineExpose({ commitToForm, validate })
</script>

<template>
  <div class="adv-params">
    <section class="adv-block">
      <h3 class="adv-title">内容审核 moderation</h3>
      <p class="adv-lead">请求级审核策略；与平台全局安全策略无关。</p>
      <FieldHint v-bind="advancedFieldMeta.moderationMode" />
      <select v-model="state.moderationMode" class="adv-select">
        <option value="default">上游默认（不传 moderation）</option>
        <option value="strict">严格 strict</option>
        <option value="disabled">关闭请求级审核 disabled</option>
      </select>

      <AdvParamToggle
        v-if="state.moderationMode === 'disabled'"
        id="adv-extra-motion"
        v-model="state.extraMotion"
        :title="advancedFieldMeta.extraMotion.label"
        :tooltip="advancedFieldMeta.extraMotion.tooltip"
        :detail="advancedFieldMeta.extraMotion.detail"
        off-summary="未开启额外肢体动作"
      />
    </section>

    <section class="adv-block">
      <h3 class="adv-title">语音打断 vad</h3>
      <p class="adv-lead">控制用户说话如何触发打断（抢话 or 说完再答）。默认不传参数，交给上游。</p>
      <AdvParamToggle
        id="adv-customize-vad"
        v-model="state.customizeVad"
        :title="advancedFieldMeta.customizeVad.label"
        :tooltip="advancedFieldMeta.customizeVad.tooltip"
        :detail="advancedFieldMeta.customizeVad.detail"
        off-summary="当前：上游默认（通常为 server，过滤语气词与底噪）"
      />

      <template v-if="state.customizeVad">
        <div class="adv-subsection">
        <FieldHint v-bind="advancedFieldMeta.vadType" />
        <div class="seg adv-seg">
          <button type="button" :class="{ on: state.vadType === 'server' }" @click="state.vadType = 'server'">
            server（降噪+句尾检测）
          </button>
          <button type="button" :class="{ on: state.vadType === 'semantic' }" @click="state.vadType = 'semantic'">
            semantic（抢话打断）
          </button>
        </div>

        <template v-if="state.vadType === 'server'">
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.vadThreshold" />
            <div class="adv-range-row">
              <input v-model.number="state.vadThreshold" type="range" min="0" max="1" step="0.05" />
              <span class="timer">{{ state.vadThreshold.toFixed(2) }}</span>
            </div>
          </div>
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.vadSilenceDurationMs" />
            <input v-model.number="state.vadSilenceDurationMs" type="number" min="200" max="6000" step="50" />
          </div>
        </template>

        <div class="adv-field">
          <FieldHint v-bind="advancedFieldMeta.vadIdleTimeoutMs" />
          <input v-model.number="state.vadIdleTimeoutMs" type="number" min="0" max="30000" step="100" placeholder="0 表示不主动开口" />
        </div>
        </div>
      </template>
    </section>

    <section class="adv-block">
      <h3 class="adv-title">模型采样 llm</h3>
      <p class="adv-lead">控制实时对话的创造性、重复度与单次回复长度，不影响人设文本本身。</p>
      <AdvParamToggle
        id="adv-customize-llm"
        v-model="state.customizeLlm"
        :title="advancedFieldMeta.customizeLlm.label"
        :tooltip="advancedFieldMeta.customizeLlm.tooltip"
        :detail="advancedFieldMeta.customizeLlm.detail"
        off-summary="当前：上游默认采样（temperature ≈ 0.7 等）"
      />

      <template v-if="state.customizeLlm">
        <div class="adv-subsection adv-grid">
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.llmTemperature" mono />
            <input v-model.number="state.llmTemperature" type="number" min="0" max="1.99" step="0.05" />
          </div>
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.llmTopP" mono />
            <input v-model.number="state.llmTopP" type="number" min="0.01" max="1" step="0.05" />
          </div>
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.llmTopK" mono />
            <input v-model.number="state.llmTopK" type="number" min="0" max="100" step="1" />
          </div>
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.llmFrequencyPenalty" mono />
            <input v-model.number="state.llmFrequencyPenalty" type="number" min="0.01" max="10" step="0.05" />
          </div>
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.llmPresencePenalty" mono />
            <input v-model.number="state.llmPresencePenalty" type="number" min="0" max="2" step="0.05" />
          </div>
          <div class="adv-field">
            <FieldHint v-bind="advancedFieldMeta.llmSeed" mono />
            <input v-model.number="state.llmSeed" type="number" min="-1" step="1" />
          </div>
          <div class="adv-field adv-span2">
            <FieldHint v-bind="advancedFieldMeta.llmMaxTokens" mono />
            <input v-model.number="state.llmMaxTokens" type="number" min="1" max="65536" step="1" />
          </div>
        </div>
      </template>
    </section>
  </div>
</template>