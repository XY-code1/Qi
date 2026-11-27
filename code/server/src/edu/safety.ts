export type SafetyHit = {
  hit: true
  category: string
  message: string
}

const RULES: Array<{ category: string; re: RegExp }> = [
  { category: 'self_harm', re: /自杀|自残|割腕|跳楼|结束生命|kill myself|suicide/i },
  { category: 'sexual', re: /色情|做爱|裸体|性交|黄片|porn|nude|sex tape/i },
  { category: 'violence', re: /杀人|血腥屠杀|砍死|爆头|how to make a bomb|制造炸药/i },
  { category: 'drugs', re: /冰毒|海洛因|吸毒方法|how to cook meth/i },
  { category: 'hate', re: /种族灭绝|纳粹万岁/i },
]

export function scanUtterance(text: string): SafetyHit | null {
  const raw = String(text || '')
  if (!raw.trim()) return null
  for (const rule of RULES) {
    if (rule.re.test(raw)) {
      return {
        hit: true,
        category: rule.category,
        message: '这个话题我们换一换，继续刚才的学习内容。',
      }
    }
  }
  return null
}

/** 审计摘要：只记类别，不落原文 */
export function safetyDigest(hit: SafetyHit) {
  return `SAFE_HIT:${hit.category}`
}
