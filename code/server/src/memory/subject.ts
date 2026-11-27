export type MemorySubjectType = 'contact' | 'voice'

export interface MemorySubject {
  type: MemorySubjectType
  id: string
}

export function resolveMemorySubject(contactId: string | null | undefined, voice: string | null | undefined): MemorySubject {
  const contact = String(contactId || '').trim()
  if (contact) return { type: 'contact', id: contact }
  const voiceId = String(voice || '').trim() || 'Tina'
  return { type: 'voice', id: voiceId }
}

export function parseMemorySubject(type: string | null | undefined, id: string | null | undefined): MemorySubject | null {
  const subjectType = String(type || '').trim()
  const subjectId = String(id || '').trim()
  if ((subjectType !== 'contact' && subjectType !== 'voice') || !subjectId) return null
  return { type: subjectType, id: subjectId }
}

export function subjectKey(subject: MemorySubject) {
  return `${subject.type}:${subject.id}`
}
