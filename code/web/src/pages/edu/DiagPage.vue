<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  EduApiError,
  eduAnswerDiag,
  eduGetDiag,
  eduMe,
  eduStartDiag,
  eduSubmitDiag,
  type EduDiag,
  type EduDiagItem,
} from '../../api/edu'
import { canEnterStudentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const LETTERS = ['A', 'B', 'C', 'D']
const router = useRouter()
const route = useRoute()
const subject = computed(() => String(route.query.subject || '数学'))
const grade = ref('7')
const attempt = ref<EduDiag | null>(null)
const current = ref<EduDiagItem | null>(null)
const picked = ref('')
const error = ref('')
const empty = ref('')
const submitting = ref(false)
const result = ref<EduDiag | null>(null)

const visualEmpty = computed(() => String(route.query.visual || '') === 'empty')
const seq = computed(() => current.value?.seq || 1)
const total = computed(() => attempt.value?.itemCount || 0)
const pct = computed(() => (total.value ? Math.round(((seq.value - (picked.value ? 0 : 1)) / total.value) * 100) : 0))
const allAnswered = computed(() => {
  const items = attempt.value?.items || []
  return items.length > 0 && items.every(i => i.answered || (current.value?.seq === i.seq && picked.value))
})

onMounted(async () => {
  try {
    const me = await eduMe()
    if (!canEnterStudentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    if (me.grade) grade.value = me.grade
    if (visualEmpty.value) {
      empty.value = '本科目诊断卷未就绪。'
      return
    }
    await boot()
  } catch {
    await router.replace('/login')
  }
})

async function boot() {
  try {
    const started = await eduStartDiag(subject.value, grade.value)
    attempt.value = started
    current.value = started.items[0] || null
  } catch (err) {
    if (err instanceof EduApiError && err.code === 'DIAG_IN_PROGRESS') {
      const id = String(err.extra.attemptId || '')
      if (id) {
        const data = await eduGetDiag(id)
        attempt.value = data
        const next = data.items.find(i => !i.answered) || data.items[data.items.length - 1]
        current.value = next || null
        return
      }
    }
    if (err instanceof EduApiError && err.code === 'DIAG_ALREADY_DONE') {
      await router.replace('/s/home')
      return
    }
    if (
      err instanceof EduApiError &&
      (err.code === 'DIAG_INSUFFICIENT_ITEMS' || err.code === 'DIAG_NO_PACK' || err.code === 'CURR_BELOW_FLOOR')
    ) {
      empty.value = err.message
      return
    }
    error.value = err instanceof EduApiError ? err.message : '无法开始摸底'
  }
}

async function next() {
  if (!attempt.value || !current.value || !picked.value || submitting.value) return
  submitting.value = true
  error.value = ''
  try {
    const data = await eduAnswerDiag(attempt.value.attemptId, current.value.seq, picked.value)
    const fresh = await eduGetDiag(attempt.value.attemptId)
    attempt.value = fresh
    if (data.nextSeq) {
      current.value = fresh.items.find(i => i.seq === data.nextSeq) || null
      picked.value = ''
    }
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '作答失败'
  } finally {
    submitting.value = false
  }
}

async function submit() {
  if (!attempt.value || submitting.value) return
  submitting.value = true
  error.value = ''
  try {
    if (current.value && picked.value && !current.value.answered) {
      await eduAnswerDiag(attempt.value.attemptId, current.value.seq, picked.value)
    }
    result.value = await eduSubmitDiag(attempt.value.attemptId)
    const fresh = await eduGetDiag(attempt.value.attemptId)
    attempt.value = fresh
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '交卷失败'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <EduShell :subtitle="result ? 'DIAGNOSTIC · 已交卷' : `DIAGNOSTIC · 七年级${subject}`" rail="edu">
    <template #hud-right>
      <span v-if="!result && !empty" class="phase">{{ seq }} / {{ total || '—' }}</span>
    </template>
    <div class="ed-main" style="max-width:720px">
      <template v-if="empty">
        <h1 class="page">入学摸底</h1>
        <div class="empty" data-testid="DIAG-EMPTY">
          <p>{{ empty }}</p>
          <p class="hint">题量不足 8 道或内容包未达下限。不会生成假计划和假掌握。</p>
          <router-link class="btn" to="/s/home">返回</router-link>
        </div>
      </template>

      <template v-else-if="result">
        <h1 class="page">摸底完成</h1>
        <p class="sub">掌握初值已写入。路径由引擎生成，不是一段 AI 课表。</p>
        <div class="mast-row" data-testid="DIAG-RESULT">
          <div class="stat">正确率<b>{{ result.correctCount ?? attempt?.correctCount ?? 0 }} / {{ result.itemCount || total }}</b></div>
          <div class="stat">已掌握初值<b>{{ result.masteredInit ?? 0 }} KP</b></div>
          <div class="stat">待补学<b>{{ result.pendingKps ?? 0 }} KP</b></div>
        </div>
        <div v-for="item in (attempt?.items || []).filter(i => i.explain)" :key="item.seq" class="banner ok">
          <p>第 {{ item.seq }} 题：{{ item.stem }} · {{ item.correct ? '正确' : '未对' }}。解析来自题库：{{ item.explain }}</p>
        </div>
        <router-link class="btn primary" data-testid="DIAG-HOME" to="/s/home">查看今日任务</router-link>
      </template>

      <template v-else-if="current">
        <h1 class="page">入学摸底</h1>
        <p class="sub">客观题来自题库。过程中不揭示解析，也没有数字人陪诊、没有跳过。</p>
        <div class="prog"><i :style="{ width: `${Math.max(pct, 8)}%` }" /></div>
        <div class="banner" data-testid="DIAG-Q">
          <div class="diag-meta">题库 #{{ current.questionId }} · 选择 · 章「{{ current.chapterTitle }}」</div>
          <p>{{ current.stem }}</p>
          <div class="choices" data-testid="DIAG-CHOICE">
            <label v-for="(choice, idx) in current.choices" :key="choice" :style="picked === choice ? { borderColor: 'var(--cyan)' } : undefined">
              <input v-model="picked" type="radio" name="q" :value="choice" />
              {{ LETTERS[idx] }}. {{ choice }}
            </label>
          </div>
          <div class="toolbar" style="margin-top:16px">
            <button
              class="btn primary"
              data-testid="DIAG-NEXT"
              :disabled="!picked || submitting || seq >= total"
              @click="next"
            >
              下一题
            </button>
            <button
              class="btn"
              data-testid="DIAG-SUBMIT"
              :disabled="!allAnswered || submitting"
              @click="submit"
            >
              {{ allAnswered ? '交卷' : '交卷（未答完）' }}
            </button>
          </div>
          <p class="hint">没有「让老师出题」「跳过摸底」。</p>
          <p v-if="error" class="err">{{ error }}</p>
        </div>
      </template>
    </div>
  </EduShell>
</template>
