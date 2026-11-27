<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { eduMe, eduReport, type EduReport } from '../../api/edu'
import { canEnterParentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const GRADE: Record<string, string> = { '7': '七年级', '8': '八年级', '9': '九年级' }

const route = useRoute()
const router = useRouter()
const report = ref<EduReport | null>(null)
const error = ref('')

const visual = computed(() => String(route.query.visual || '') === 'report')

const FIXTURE: EduReport = {
  id: 'visual-report',
  lessonId: 'visual',
  createdAt: Date.now(),
  startedAt: Date.now(),
  endedAt: Date.now(),
  timeLabel: '11-26 19:20',
  subject: '数学',
  grade: '8',
  edition: '人教',
  studentLogin: '小明',
  kpTitle: '一次函数',
  durationMs: 1120000,
  durationLabel: '18:40',
  attempts: 3,
  correct: 2,
  status: 'done',
  protected: false,
  offTopic: true,
  weakPoints: '斜率正负与图象方向',
  summary: '能说出 y=kx+b，对 k<0 仍需变式巩固。课中曾短暂跑题后拉回。',
}

onMounted(async () => {
  if (visual.value) {
    report.value = FIXTURE
    return
  }
  try {
    const me = await eduMe()
    if (!canEnterParentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    report.value = await eduReport(String(route.params.id || ''))
  } catch {
    error.value = '报告不存在或没有权限'
  }
})

function rangeLabel(row: EduReport) {
  const start = new Date(row.startedAt)
  const end = row.endedAt ? new Date(row.endedAt) : null
  const fmt = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  }
  return `${fmt(start)}${end ? `–${padTime(end)}` : ''} · ${row.studentLogin} · ${GRADE[row.grade] || row.grade} · ${row.edition}`
}

function padTime(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function durationText(row: EduReport) {
  const sec = Math.max(0, Math.floor(row.durationMs / 1000))
  return `${Math.floor(sec / 60)} 分 ${sec % 60} 秒`
}
</script>

<template>
  <EduShell subtitle="REPORT" rail="parent">
    <template #hud-right>
      <router-link class="linkish" data-testid="RPT-BACK" to="/p/reports">← 返回列表</router-link>
    </template>
    <div class="ed-main" style="max-width:720px">
      <p v-if="error" class="err">{{ error }}</p>
      <template v-else-if="report">
        <h1 class="page">{{ report.subject }}{{ report.kpTitle ? ` · ${report.kpTitle}` : '' }}</h1>
        <p class="sub">{{ rangeLabel(report) }}</p>
        <dl class="def" data-testid="RPT-FIELDS">
          <dt>时长</dt>
          <dd>{{ durationText(report) }}</dd>
          <dt>练习</dt>
          <dd>尝试 {{ report.attempts }} 次，正确 {{ report.correct }} 次（正确数不超过尝试数）</dd>
          <dt>薄弱点</dt>
          <dd>{{ report.weakPoints || '—' }}</dd>
          <dt>老师总结</dt>
          <dd>{{ report.summary }}</dd>
          <dt>内容保护</dt>
          <dd>{{ report.protected ? '有保护提示' : '否' }}</dd>
        </dl>
        <p class="hint">没有「把错题改成对」的按钮。</p>
      </template>
    </div>
  </EduShell>
</template>
