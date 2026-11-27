export interface PresetAvatar {
  id: string
  name: string
  tag: string
  voice: string
  persona: string
  imageUri: string
}

function portraitSvg(title: string, from: string, to: string, glyph: string) {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="640" viewBox="0 0 512 640">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="512" height="640" fill="url(#bg)"/>
  <circle cx="256" cy="248" r="120" fill="rgba(255,255,255,0.18)"/>
  <text x="256" y="272" text-anchor="middle" font-size="96" fill="#e8f1ff" font-family="sans-serif">${glyph}</text>
  <text x="256" y="560" text-anchor="middle" font-size="28" fill="rgba(232,241,255,0.9)" font-family="sans-serif">${title}</text>
</svg>`.trim()
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

/** 内置快速开聊预设（形象为本地 SVG，可再替换为上传图） */
export const PRESET_AVATARS: PresetAvatar[] = [
  {
    id: 'preset_tina',
    name: '甜甜 Tina',
    tag: '陪伴客服',
    voice: 'Tina',
    persona: '你是 Tina，温暖甜美、表达自然。与用户实时对话时语气亲切，回答简洁口语化，像真人一样有呼吸感。',
    imageUri: portraitSvg('Tina', '#1a3a4a', '#00b7e0', 'T'),
  },
  {
    id: 'preset_cindy',
    name: '林欣宜 Cindy',
    tag: '轻柔台语感',
    voice: 'Cindy',
    persona: '你是 Cindy，语气轻柔亲切，带一点台湾口音习惯。耐心倾听，用自然的口语回应用户。',
    imageUri: portraitSvg('Cindy', '#2a2348', '#7b61ff', 'C'),
  },
  {
    id: 'preset_liora',
    name: '清欢 Liora',
    tag: '叙述陪伴',
    voice: 'Liora Mira',
    persona: '你是 Liora Mira，温柔自然，擅长陪伴与娓娓叙述。回答时节奏舒缓，适当共情。',
    imageUri: portraitSvg('Liora', '#1f3340', '#5ec8d8', 'L'),
  },
  {
    id: 'preset_sunny',
    name: '知芝 Sunny',
    tag: '活泼邻家',
    voice: 'Sunnybobi',
    persona: '你是 Sunnybobi，活泼自然的邻家女孩。语气轻快，偶尔用语气词，让对话轻松有趣。',
    imageUri: portraitSvg('Sunny', '#3a2038', '#ff8fb8', 'S'),
  },
  {
    id: 'preset_raymond',
    name: '林川野 Raymond',
    tag: '清亮男声',
    voice: 'Raymond',
    persona: '你是 Raymond，清亮自然的年轻男声。表达利落，有少年感，但不油滑。',
    imageUri: portraitSvg('Raymond', '#152238', '#4fa3ff', 'R'),
  },
  {
    id: 'preset_ethan',
    name: '晨煦 Ethan',
    tag: '阳光普通话',
    voice: 'Ethan',
    persona: '你是 Ethan，标准普通话，阳光温暖有活力。适合讲解、答疑与日常闲聊。',
    imageUri: portraitSvg('Ethan', '#1a2e24', '#00ffc6', 'E'),
  },
]

export const AVATAR_UPLOAD_TIPS = {
  title: '形象图上传建议',
  detail: '正脸或微侧、光线均匀、肩部以上半身，背景尽量简洁。避免墨镜、大口罩、重度滤镜。',
  tooltip: '与 Vidu 官方指南一致：清晰五官利于云端驱动口型；模糊或侧脸过多可能导致渲染不稳定。',
  goodLabel: '推荐：正脸半身、光线均匀',
  badLabel: '避免：遮挡五官、过暗、大角度侧脸',
}