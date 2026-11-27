export type ChatRole = 'user' | 'assistant' | 'system'

export interface ParsedChatMessage {
  role: ChatRole
  content: string
  sourceEventId: string | null
  metadata: Record<string, unknown>
}

const SKIP_TYPES = new Set([1, 2, 5, 6, 7])

export function parseSignalChat(raw: string, direction: 'client' | 'upstream'): ParsedChatMessage | null {
  let data: any
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const type = Number(data.type)
  if (SKIP_TYPES.has(type)) return null
  const payload = data.payload && typeof data.payload === 'object' ? data.payload : {}

  if (type === 99 || payload.text_msg) {
    if (direction !== 'client') return null
    const msg = payload.text_msg && typeof payload.text_msg === 'object' ? payload.text_msg : {}
    const content = String(msg.content || payload.content || '').trim()
    if (!content) return null
    return {
      role: 'user',
      content,
      sourceEventId: firstId(msg.msg_id, data.seq_id != null ? `c99:${data.seq_id}` : null),
      metadata: { type: 99, direction },
    }
  }

  const content = String(payload.text || payload.transcript || payload.content || '').trim()
  if (!content) return null
  const rawRole = String(payload.role || payload.speaker || payload.from || '').toLowerCase()
  const role = mapRole(rawRole, direction)
  return {
    role,
    content,
    sourceEventId: firstId(
      payload.event_id,
      payload.id,
      payload.msg_id,
      data.seq_id != null ? `${direction}:${type || 't'}:${data.seq_id}` : null,
    ),
    metadata: { type: Number.isFinite(type) ? type : null, direction, rawRole: rawRole || null },
  }
}

function mapRole(rawRole: string, direction: 'client' | 'upstream'): ChatRole {
  if (['user', 'human', 'local', 'customer'].includes(rawRole)) return 'user'
  if (rawRole === 'system') return 'system'
  if (['assistant', 'avatar', 'bot', 'agent', 'dh'].includes(rawRole)) return 'assistant'
  return direction === 'client' ? 'user' : 'assistant'
}

function firstId(...values: unknown[]) {
  for (const value of values) {
    const text = String(value ?? '').trim()
    if (text) return text.slice(0, 120)
  }
  return null
}
