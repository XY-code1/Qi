<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { eduMe, eduWeek, type EduPathItem } from '../../api/edu'
import { canEnterParentUi, canEnterStudentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const router = useRouter()
const days = ref<Array<{ date: string; today: boolean; items: EduPathItem[] }>>([])
const needDiag = ref(false)
const loaded = ref(false)

const labels = computed(() =>
  days.value.map(day => {
    const [, m, d] = day.date.split('-')
    const dt = new Date(Number(day.date.slice(0, 4)), Number(m) - 1, Number(d))
    const wd = WEEKDAYS[dt.getDay()]
    const title = day.today ? `今天 ${m}/${d}` : `${wd} ${m}/${d}`
    const first = day.items[0]
    return {
      ...day,
      heading: title,
      text: first ? first.title : day.today ? '今日无待学项' : '休息 / 错题订正',
      chip: first ? (first.status === 'in_lesson' ? { cls: 'ok', text: '进行中' } : { cls: 'warn', text: '待学' }) : null,
    }
  }),
)

onMounted(async () => {
  try {
    const me = await eduMe()
    if (!canEnterStudentUi(me.role) && !canEnterParentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    const data = await eduWeek()
    days.value = data.days || []
    needDiag.value = Boolean(data.needDiag)
    loaded.value = true
  } catch {
    await router.replace('/login')
  }
})
</script>

<template>
  <EduShell subtitle="WEEK · 只读" rail="edu">
    <template #hud-right>
      <router-link class="linkish" to="/s/home">今日</router-link>
    </template>
    <div class="ed-main wide">
      <h1 class="page">本周学习计划</h1>
      <p class="sub">与路径表一致。不能拖改顺序（可后）。</p>
      <div v-if="loaded && needDiag" class="empty" data-testid="WEEK-EMPTY">
        <p>暂无计划。请先完成摸底。</p>
        <p class="hint">不会展示假的七日日程。</p>
        <router-link class="btn primary" data-testid="WEEK-DIAG" to="/s/diag?subject=数学">开始诊断</router-link>
      </div>
      <div v-else class="week" data-testid="WEEK-GRID">
        <div v-for="day in labels" :key="day.date" class="day" :class="{ today: day.today }">
          <h4>{{ day.heading }}</h4>
          <p>{{ day.text }}</p>
          <span v-if="day.chip" class="chip" :class="day.chip.cls">{{ day.chip.text }}</span>
        </div>
      </div>
    </div>
  </EduShell>
</template>
