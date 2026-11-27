/**
 * 长期记忆：阈值、开关默认值、摘要 Prompt 集中在此。
 * 环境变量可覆盖默认；用户在 UI/API 里改的设置写入 memory_settings。
 */

function envBool(key: string, fallback: boolean) {
  const raw = process.env[key]
  if (raw == null || raw.trim() === '') return fallback
  return !['0', 'false', 'off', 'no'].includes(raw.trim().toLowerCase())
}

function envInt(key: string, fallback: number, min: number, max: number) {
  const parsed = Number.parseInt(String(process.env[key] || ''), 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, parsed))
}

export const MEMORY_SUMMARY_PROMPT = `你是数字人的长期记忆管理器。请将【已有记忆】和【新对话内容】融合为一份新的记忆摘要。
要求：
1. 保留用户关键个人信息：称呼、职业、家庭、习惯、偏好（饮食/话题/沟通风格）
2. 保留重要事实：做过的决定、约定、计划、承诺
3. 保留情感与关系状态：用户当前情绪基调、与数字人的关系进展
4. 冲突信息以最新为准，删除过时内容
5. 输出为分条目的简洁结构化文本，总长不超过 500 字
6. 只输出摘要正文，不要任何解释

【已有记忆】
{old_summary}
【新对话内容】
{conversation}
`

export const MEMORY_INJECT_PREFIX = '[你的长期记忆 - 来自之前和用户的对话，自然运用但不要生硬复述]'
export const MEMORY_INJECT_SUFFIX = '[长期记忆结束]'

export function getMemoryConfig() {
  return {
    enabledDefault: envBool('MEMORY_ENABLED', true),
    autoInjectDefault: envBool('MEMORY_AUTO_INJECT', true),
    summaryThreshold: envInt('MEMORY_SUMMARY_THRESHOLD', 20, 4, 200),
    idleTimeoutSeconds: envInt('MEMORY_IDLE_TIMEOUT_SECONDS', 600, 10, 7200),
    writeRetryAttempts: envInt('MEMORY_WRITE_RETRIES', 3, 1, 8),
    writeRetryBaseMs: envInt('MEMORY_WRITE_RETRY_BASE_MS', 20, 5, 500),
    maxMessageChars: envInt('MEMORY_MAX_MESSAGE_CHARS', 8_000, 200, 20_000),
    incrementalWindowMs: envInt('MEMORY_INCREMENTAL_WINDOW_MS', 3_000, 500, 15_000),
    summaryMaxAttempts: envInt('MEMORY_SUMMARY_MAX_ATTEMPTS', 3, 1, 8),
    summaryRetryBaseMs: envInt('MEMORY_SUMMARY_RETRY_BASE_MS', 400, 50, 8_000),
    summaryTimeoutMs: envInt('MEMORY_SUMMARY_TIMEOUT_MS', 30_000, 3_000, 120_000),
    summaryMaxTokens: envInt('MEMORY_SUMMARY_MAX_TOKENS', 800, 200, 2_000),
    summaryMaxConversationChars: envInt('MEMORY_SUMMARY_MAX_CONVERSATION_CHARS', 12_000, 1_000, 40_000),
    prompt: MEMORY_SUMMARY_PROMPT,
    injectPrefix: MEMORY_INJECT_PREFIX,
    injectSuffix: MEMORY_INJECT_SUFFIX,
  }
}

export function wrapMemoryForInject(content: string) {
  const body = content.trim()
  if (!body) return ''
  return `${MEMORY_INJECT_PREFIX}\n${body}\n${MEMORY_INJECT_SUFFIX}`
}
