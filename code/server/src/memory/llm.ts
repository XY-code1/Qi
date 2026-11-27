import { loadConfig } from '../config'
import { getMemoryConfig } from './config'

export class SummaryModelUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SummaryModelUnavailableError'
  }
}

export interface SummaryLlmResult {
  content: string
  promptTokens: number
  completionTokens: number
  model: string
}

export function fillSummaryPrompt(oldSummary: string, conversation: string) {
  return getMemoryConfig().prompt
    .replace('{old_summary}', oldSummary.trim() || '（无）')
    .replace('{conversation}', conversation.trim() || '（无新对话）')
}

export async function completeSummary(oldSummary: string, conversation: string): Promise<SummaryLlmResult> {
  const chat = loadConfig().chat
  if (!chat.baseUrl || !chat.apiKey) {
    throw new SummaryModelUnavailableError('摘要未启用：请打开 /setup?tab=memory 填写 OPENAI_BASE_URL / OPENAI_API_KEY / OPENAI_MODEL')
  }
  const config = getMemoryConfig()
  const prompt = fillSummaryPrompt(oldSummary, conversation)
  const url = `${chat.baseUrl.replace(/\/$/, '')}/chat/completions`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), config.summaryTimeoutMs)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${chat.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: chat.model || 'gpt-4o-mini',
        messages: [
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        max_tokens: config.summaryMaxTokens,
      }),
      signal: controller.signal,
    })
    const raw = await response.text()
    if (!response.ok) {
      throw new Error(`摘要模型 HTTP ${response.status}: ${raw.slice(0, 240)}`)
    }
    let data: any
    try {
      data = JSON.parse(raw)
    } catch {
      throw new Error('摘要模型返回非 JSON')
    }
    const content = String(data?.choices?.[0]?.message?.content ?? '').trim()
    if (!content) throw new Error('摘要模型返回空正文')
    const promptTokens = numberOrEstimate(data?.usage?.prompt_tokens, prompt.length)
    const completionTokens = numberOrEstimate(data?.usage?.completion_tokens, content.length)
    return {
      content: content.slice(0, 2_000),
      promptTokens,
      completionTokens,
      model: String(data?.model || chat.model || 'openai-compatible'),
    }
  } finally {
    clearTimeout(timer)
  }
}

function numberOrEstimate(value: unknown, chars: number) {
  const parsed = Number(value)
  if (Number.isFinite(parsed) && parsed >= 0) return Math.round(parsed)
  return Math.max(1, Math.ceil(chars / 4))
}
