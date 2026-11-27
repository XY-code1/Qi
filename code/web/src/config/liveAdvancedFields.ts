import type { LiveCreateSessionInput } from '../types'

export type ModerationMode = 'default' | 'strict' | 'disabled'
export type VadType = 'server' | 'semantic'

export interface AdvancedLiveParamsState {
  moderationMode: ModerationMode
  extraMotion: boolean
  customizeVad: boolean
  vadType: VadType
  vadThreshold: number
  vadSilenceDurationMs: number
  vadIdleTimeoutMs: number
  customizeLlm: boolean
  llmTemperature: number
  llmTopP: number
  llmTopK: number
  llmFrequencyPenalty: number
  llmPresencePenalty: number
  llmSeed: number
  llmMaxTokens: number
}

export const defaultAdvancedLiveParams = (): AdvancedLiveParamsState => ({
  moderationMode: 'default',
  extraMotion: false,
  customizeVad: false,
  vadType: 'server',
  vadThreshold: 0.5,
  vadSilenceDurationMs: 400,
  vadIdleTimeoutMs: 0,
  customizeLlm: false,
  llmTemperature: 0.7,
  llmTopP: 0.8,
  llmTopK: 20,
  llmFrequencyPenalty: 1,
  llmPresencePenalty: 0.3,
  llmSeed: -1,
  llmMaxTokens: 50,
})

export interface FieldMeta {
  label: string
  detail: string
  tooltip: string
}

export const advancedFieldMeta = {
  moderationMode: {
    label: '内容审核策略',
    detail: '控制创建会话时是否携带请求级 moderation。选「上游默认」则不传该字段，由 Vidu 使用其默认策略。',
    tooltip: 'strict：启用请求级严格策略；disabled：关闭请求级开关（平台侧安全策略仍会生效，无法完全绕过）。',
  },
  extraMotion: {
    label: '额外肢体动作',
    detail: '仅在「关闭请求级审核」时可勾选。开启后数字人可能呈现更大幅度的动作，需符合上游限制。',
    tooltip: '上游约定：extra_motion 仅在 moderation=disabled 时生效；与平台全局内容安全策略是两回事。',
  },
  customizeVad: {
    label: '自定义打断 / VAD',
    detail: '关闭时不上传 vad 对象，由上游默认（通常为 server 模式，过滤语气词与底噪）。',
    tooltip: 'semantic：用户一开始说话就立刻打断数字人；server：先判停再说，可调阈值与静默时长。',
  },
  vadType: {
    label: 'VAD 模式',
    detail: 'server 侧重降噪与「说完再答」；semantic 侧重「抢话」式即时打断。',
    tooltip: '通话中仍可用舞台「打断」按钮发 type=7；此处配置的是上游自动打断策略。',
  },
  vadThreshold: {
    label: '噪声过滤强度',
    detail: '仅 server 模式有效。0～1，数值越低过滤越少、越敏感；越高越不易被杂音触发。',
    tooltip: '默认 0.5。嘈杂环境可适当调高，安静环境可调低以提升响应速度。',
  },
  vadSilenceDurationMs: {
    label: '句尾静默时长 (ms)',
    detail: '仅 server 模式：用户停顿多久后认定为一句结束并触发回复。范围 200～6000。',
    tooltip: '默认 400ms。过短易截断，过长显得反应慢。',
  },
  vadIdleTimeoutMs: {
    label: '主动开口等待 (ms)',
    detail: '静音多久后数字人主动发起一轮对话。填 0 表示不主动开口；否则 500～30000。',
    tooltip: '适合需要数字人暖场的场景；普通问答建议保持 0。',
  },
  customizeLlm: {
    label: '自定义大模型输出',
    detail: '关闭时不传 llm 对象，使用上游默认采样参数。',
    tooltip: '影响实时对话的创造性、重复度与单次回复长度，不影响人设/knowledge 文本本身。',
  },
  llmTemperature: {
    label: 'Temperature（创造性）',
    detail: '0.0～2.0（不含 2.0）。越高越发散，越低越稳定。',
    tooltip: '客服/宣教类建议偏低；陪伴闲聊可略高。',
  },
  llmTopP: {
    label: 'Top P（核采样下界）',
    detail: '0～1，默认 0.8。与 temperature 共同约束用词多样性。',
    tooltip: '一般保持默认即可，仅在需要更强约束时微调。',
  },
  llmTopK: {
    label: 'Top K',
    detail: '0～100，默认 20。限制每步候选词数量。',
    tooltip: '越小输出越「死板」，越大越随机。',
  },
  llmFrequencyPenalty: {
    label: 'Frequency Penalty',
    detail: '须大于 0；1.0 为无惩罚，大于 1 抑制重复，小于 1 反而鼓励重复。',
    tooltip: '数字人出现口头禅循环时可适当提高到 1.1～1.3。',
  },
  llmPresencePenalty: {
    label: 'Presence Penalty（话题广度）',
    detail: '0～2，默认 0.3。越高越倾向引入新话题。',
    tooltip: '长时间单主题深聊时可略降；希望多跳话题时可略升。',
  },
  llmSeed: {
    label: '随机种子',
    detail: '-1 表示每次随机；0～2³¹−1 为固定种子，便于复现同类回复风格。',
    tooltip: '调试参数时使用固定种子；线上对话通常保持 -1。',
  },
  llmMaxTokens: {
    label: '单次最大输出 Token',
    detail: '1～65536，默认 50。限制数字人一轮口语化的最大长度。',
    tooltip: '实时口语场景不宜过大，否则延迟与打断体验变差。',
  },
} satisfies Record<string, FieldMeta>

function clampNumber(value: number, min: number, max: number, label: string) {
  if (!Number.isFinite(value)) throw new Error(`${label} 须为数字`)
  if (value < min || value > max) throw new Error(`${label} 须在 ${min}～${max} 之间`)
  return value
}

export function validateAndBuildAdvancedPayload(
  state: AdvancedLiveParamsState,
): Pick<LiveCreateSessionInput, 'moderation' | 'extraMotion' | 'vad' | 'llm'> {
  const result: Pick<LiveCreateSessionInput, 'moderation' | 'extraMotion' | 'vad' | 'llm'> = {}

  if (state.moderationMode === 'strict') result.moderation = 'strict'
  if (state.moderationMode === 'disabled') result.moderation = 'disabled'
  if (state.moderationMode === 'disabled' && state.extraMotion) result.extraMotion = true

  if (state.customizeVad) {
    const vad: Record<string, unknown> = { type: state.vadType }
    if (state.vadType === 'server') {
      vad.threshold = clampNumber(state.vadThreshold, 0, 1, '噪声过滤强度')
      vad.silence_duration_ms = clampNumber(state.vadSilenceDurationMs, 200, 6000, '句尾静默时长')
    }
    const idle = state.vadIdleTimeoutMs
    if (idle !== 0) clampNumber(idle, 500, 30000, '主动开口等待')
    vad.idle_timeout_ms = idle
    result.vad = vad
  }

  if (state.customizeLlm) {
    result.llm = {
      temperature: clampNumber(state.llmTemperature, 0, 1.999, 'Temperature'),
      top_p: clampNumber(state.llmTopP, 0.0001, 1, 'Top P'),
      top_k: clampNumber(state.llmTopK, 0, 100, 'Top K'),
      frequency_penalty: clampNumber(state.llmFrequencyPenalty, 0.0001, 10, 'Frequency Penalty'),
      presence_penalty: clampNumber(state.llmPresencePenalty, 0, 2, 'Presence Penalty'),
      seed: clampNumber(state.llmSeed, -1, 2_147_483_647, '随机种子'),
      max_tokens: clampNumber(state.llmMaxTokens, 1, 65536, '最大输出 Token'),
    }
  }

  return result
}

export function applyAdvancedPayloadToForm(
  form: LiveCreateSessionInput,
  state: AdvancedLiveParamsState,
) {
  const built = validateAndBuildAdvancedPayload(state)
  form.moderation = built.moderation
  form.extraMotion = built.extraMotion
  form.vad = built.vad
  form.llm = built.llm
}