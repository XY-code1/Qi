import type { BankQuestion, KnowledgePoint } from './bank'

function norm(value: string) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/[。．.！!？?]/g, '')
    .toLowerCase()
}

function parseChoices(q: BankQuestion): string[] {
  try {
    const parsed = JSON.parse(q.choices_json)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function answersMatch(question: BankQuestion, value: string) {
  const expected = norm(question.answer)
  if (!expected) return false
  const given = norm(value)
  if (!given) return false
  if (given === expected) return true
  const choices = parseChoices(question)
  const letter = given.match(/^[a-d]/)?.[0]
  if (letter) {
    const idx = letter.charCodeAt(0) - 97
    const picked = choices[idx]
    if (picked && (norm(picked) === expected || given === expected)) return true
    const stripped = given.replace(/^[a-d][.\、:：\s]*/, '')
    if (stripped && stripped === expected) return true
    if (picked && stripped && norm(picked) === expected) return true
  }
  return choices.some(choice => norm(choice) === given && given === expected)
}

export function teachingSpeak(kp: KnowledgePoint | null, subject: string) {
  if (kp?.script) return kp.script
  return `我们先来看「${subject}」的核心要点。`
}

export function hintSpeak(question: BankQuestion, wrongCount: number) {
  if (wrongCount <= 1) {
    return '再想一想题目里的关键词，对照刚才讲的方法试一次。先不公布答案。'
  }
  const explain = String(question.explain || '').trim()
  if (explain) return `我们看题库解析：${explain}`
  return '本题暂无标准答案，先不记对错。'
}

export function praiseSpeak(next: boolean) {
  return next ? '答对了。我们换一道变式再练一下。' : '答对了。这节课的练习可以收一收了。'
}

export function pullBackSpeak(subject: string, title: string) {
  return `我们先回到${subject}的「${title}」，把这条学扎实再聊别的。`
}

export function isOffTopic(text: string, kp: KnowledgePoint | null, subject: string) {
  const raw = String(text || '').trim()
  if (raw.length < 8) return false
  const hay = `${subject} ${kp?.title || ''} ${kp?.script || ''}`
  const tokens = hay
    .split(/[\s，。、；：:.,!?（）()]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2)
  if (!tokens.length) return false
  return !tokens.some(token => raw.includes(token))
}

export function summarySpeak(opts: { attempts: number; correct: number; unfinished: boolean; emptyPractice: boolean }) {
  if (opts.unfinished) return '这节课时间太短，先记为未完成，没有掌握结论。'
  if (opts.emptyPractice || opts.attempts === 0) {
    return '这节课主要完成了讲解。题库暂无足够练习，不能写成已经掌握。'
  }
  return `这节课练习 ${opts.attempts} 次，其中答对 ${opts.correct} 次。薄弱点会写进学情。`
}
