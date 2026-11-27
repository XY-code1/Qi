<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  EduApiError,
  eduCreateLesson,
  eduLogout,
  eduMe,
  eduToday,
  type EduPathItem,
} from '../../api/edu'
import { canEnterStudentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const GRADE_LABEL: Record<string, string> = { '7': '七年级', '8': '八年级', '9': '九年级' }
const SUBJECTS = ['数学', '语文', '英语']

const router = useRouter()
const route = useRoute()
const loginName = ref('')
const grade = ref('7')
const items = ref<EduPathItem[]>([])
const starting = ref('')
const error = ref('')
const loaded = ref(false)

const visualEmpty = computed(() => String(route.query.visual || '') === 'empty')
const packReady = computed(() => !visualEmpty.value && grade.value === '7')
const subtitle = computed(
  () => `STUDENT · ${loginName.value || '同学'} · ${GRADE_LABEL[grade.value] || grade.value}`,
)
const needDiag = ref(true)
const showDone = computed(() => packReady.value && loaded.value && items.value.length === 0 && !needDiag.value)

onMounted(async () => {
  try {
    const me = await eduMe()
    if (!canEnterStudentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    loginName.value = me.login
    if (me.grade) grade.value = me.grade
    if (packReady.value) {
      const today = await eduToday()
      items.value = today.items || []
      needDiag.value = Boolean(today.needDiag)
    }
    loaded.value = true
  } catch {
    await router.replace('/login')
  }
})

async function logout() {
  await eduLogout().catch(() => undefined)
  await router.replace('/login')
}

async function start(item: EduPathItem) {
  if (starting.value) return
  starting.value = item.pathItemId
  error.value = ''
  try {
    const lesson = await eduCreateLesson(item.pathItemId, { subject: item.subject, grade: item.grade })
    await router.replace(`/s/class/${lesson.lessonId}`)
  } catch (err) {
    if (err instanceof EduApiError && err.code === 'ORCH_CONCURRENT_LESSON') {
      const lessonId = String(err.extra.lessonId || '')
      if (lessonId) {
        await router.replace(`/s/class/${lessonId}`)
        return
      }
    }
    error.value = err instanceof EduApiError ? err.message : '无法开课'
  } finally {
    starting.value = ''
  }
}
</script>

<template>
  <EduShell :subtitle="subtitle" rail="edu">
    <template #hud-right>
      <span class="badge" data-testid="STU-GRADE">{{ GRADE_LABEL[grade] || grade }}</span>
      <router-link v-if="packReady && !needDiag" class="linkish" data-testid="STU-WEEK" to="/s/week">本周计划</router-link>
      <router-link v-if="packReady && !needDiag" class="linkish" data-testid="STU-WRONG" to="/s/wrong">错题本</router-link>
      <button class="linkish" type="button" data-testid="STU-LOGOUT" @click="logout">退出</button>
    </template>
    <div class="ed-main">
      <h1 class="page">今日任务</h1>
      <p v-if="packReady && needDiag" class="sub">还没有数学学习路径。请先摸底，不能直接上课。</p>
      <p v-else-if="packReady" class="sub">来自学习路径，不是抽该科第一条知识点。没有「AI 已规划 21 天」空横幅。</p>
      <p v-else class="sub">本期完整包先做七年级语数英。</p>
      <p v-if="error" class="err">{{ error }}</p>

      <div v-if="!packReady" class="empty" data-testid="STU-SUBJ">
        <p>该年级内容包尚未就绪。</p>
        <p class="hint">不会生成空的学习计划或假课表。本期完整包先做七年级语数英。</p>
        <button class="btn" disabled data-testid="STU-DIAG">开始诊断</button>
      </div>

      <div v-else-if="showDone" class="empty" data-testid="STU-SUBJ">
        <p>今天的任务已完成。</p>
        <p class="hint">可以去错题本订正，或查看本周计划。不会再抽一条新知识点凑课。</p>
        <router-link class="btn primary" to="/s/wrong">去错题本</router-link>
      </div>

      <div v-else-if="needDiag" class="cards" data-testid="STU-SUBJ">
        <div v-for="subject in SUBJECTS" :key="subject" class="subj">
          <span class="meta">{{ subject }} · 未诊断</span>
          <h3>入学摸底</h3>
          <p>8–16 道库内客观题。不会打开数字人课堂。</p>
          <router-link
            class="btn primary"
            data-testid="STU-DIAG"
            :to="`/s/diag?subject=${encodeURIComponent(subject)}`"
          >
            开始诊断
          </router-link>
        </div>
        <div class="subj disabled">
          <span class="meta">开始上课</span>
          <h3>有理数</h3>
          <p>无路径项，按钮禁用。</p>
          <p class="hint" data-testid="STU-DISABLED">无路径项，不能上课</p>
          <button class="btn" disabled data-testid="STU-START">开始上课</button>
        </div>
      </div>

      <div v-else class="cards" data-testid="STU-SUBJ">
        <div v-for="(item, idx) in items" :key="item.pathItemId" class="subj" :class="{ disabled: idx > 0 }">
          <span class="meta">{{ item.subject }} · pathItem</span>
          <h3>{{ item.title }}</h3>
          <p v-if="idx === 0">预计 15–20 分钟 · 基础难度</p>
          <p v-else>需先完成前面的任务。</p>
          <button
            v-if="idx === 0"
            class="btn primary"
            data-testid="STU-START"
            :disabled="Boolean(starting)"
            @click="start(item)"
          >
            {{ starting === item.pathItemId ? '正在请老师…' : '开始上课' }}
          </button>
          <button v-else class="btn" disabled>排队第 {{ idx + 1 }} 项</button>
        </div>
      </div>
    </div>
  </EduShell>
</template>
