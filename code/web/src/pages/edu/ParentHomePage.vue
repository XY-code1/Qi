<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  EduApiError,
  eduLogout,
  eduMastery,
  eduMe,
  eduReports,
  eduStartConsult,
  type EduReport,
} from '../../api/edu'
import { canEnterParentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const router = useRouter()
const route = useRoute()
const childLogin = ref('')
const bound = ref(false)
const q = ref('')
const items = ref<EduReport[]>([])
const error = ref('')
const asking = ref(false)
const loaded = ref(false)
const mastery = ref<Array<{ subject: string; mastered: number; total: number; nextKpTitle: string | null }>>([])

const visualEmpty = computed(() => String(route.query.visual || '') === 'empty')
const showEmpty = computed(() => visualEmpty.value || (loaded.value && items.value.length === 0 && !q.value))

onMounted(async () => {
  try {
    const me = await eduMe()
    if (!canEnterParentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    childLogin.value = me.childLogin || ''
    bound.value = me.bound
    if (!visualEmpty.value) {
      await load()
      const mast = await eduMastery().catch(() => ({ bySubject: [] }))
      mastery.value = mast.bySubject || []
    }
    loaded.value = true
  } catch {
    await router.replace('/login')
  }
})

async function load() {
  const data = await eduReports(q.value)
  items.value = data.items
}

async function logout() {
  await eduLogout().catch(() => undefined)
  await router.replace('/login')
}

async function ask() {
  if (asking.value) return
  asking.value = true
  error.value = ''
  try {
    const consult = await eduStartConsult()
    await router.push(`/p/ask/${consult.consultId}`)
  } catch (err) {
    if (err instanceof EduApiError && err.code === 'ORCH_PARENT_CHILD_BUSY') {
      await router.push('/p/busy')
      return
    }
    if (err instanceof EduApiError && err.code.startsWith('DH_')) {
      const cid = String(err.extra.consultId || '')
      await router.push(cid ? `/p/ask/${cid}` : '/p/ask/fail')
      return
    }
    error.value = err instanceof EduApiError ? err.message : '暂时无法问老师'
  } finally {
    asking.value = false
  }
}

function chip(row: EduReport) {
  if (row.protected) return { cls: 'danger', text: '有保护提示' }
  if (row.status !== 'done') return { cls: 'warn', text: '未完成' }
  return { cls: 'ok', text: '已完成' }
}
</script>

<template>
  <EduShell :subtitle="childLogin ? `PARENT · ${childLogin}` : 'PARENT'" rail="parent">
    <template #hud-right>
      <button
        v-if="bound"
        class="btn small"
        type="button"
        data-testid="PAR-ASK"
        :disabled="asking"
        @click="ask"
      >
        问老师
      </button>
      <router-link class="linkish" data-testid="PAR-IMPORT" to="/p/import">导入</router-link>
      <button class="linkish" type="button" data-testid="PAR-LOGOUT" @click="logout">退出</button>
    </template>
    <div class="ed-main">
      <h1 class="page">学习进度</h1>
      <p class="sub">数字来自掌握表。掌握 4/24 不会写成 80%。没有完整仪表盘图表，没有改分。</p>
      <div v-if="mastery.length" class="mast-row" data-testid="PAR-MAST">
        <div v-for="row in mastery" :key="row.subject" class="stat">
          {{ row.subject }}掌握
          <b>{{ row.mastered }} / {{ row.total }}</b>
          <span class="hint">{{ row.nextKpTitle ? `下一步：${row.nextKpTitle}` : '尚未诊断' }}</span>
        </div>
      </div>
      <h1 class="page" style="margin-top:12px">学情报告</h1>
      <p class="sub">结课后自动出现，不用点生成。没有「开始上课」主按钮。</p>
      <p v-if="error" class="err">{{ error }}</p>

      <div v-if="showEmpty" class="empty" data-testid="PAR-LIST">
        <p>还没有学习报告。</p>
        <p class="hint">绑定孩子后，让孩子上一节课，这里会自动出现记录。</p>
        <router-link v-if="!bound" class="btn" to="/bind">去绑定</router-link>
      </div>

      <template v-else>
        <div class="toolbar">
          <input
            data-testid="PAR-SEARCH"
            v-model="q"
            class="search"
            placeholder="搜索科目或知识点…"
            @change="load"
            @keydown.enter="load"
          />
          <span class="hint">按时间倒序 · 共 {{ items.length }} 条</span>
        </div>
        <div class="table-wrap">
          <table class="table" data-testid="PAR-LIST">
            <thead>
              <tr>
                <th>#</th>
                <th>时间</th>
                <th>科目</th>
                <th>时长</th>
                <th>练习</th>
                <th>状态</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in items" :key="row.id">
                <td>{{ row.seq }}</td>
                <td>{{ row.timeLabel }}</td>
                <td>{{ row.subject }}{{ row.kpTitle ? ` · ${row.kpTitle}` : '' }}</td>
                <td>{{ row.durationLabel }}</td>
                <td>{{ row.correct }}/{{ row.attempts }}</td>
                <td>
                  <span
                    class="chip"
                    :class="chip(row).cls"
                    :data-testid="row.protected ? 'PAR-ALERT' : row.status !== 'done' ? 'PAR-UNFIN' : undefined"
                  >
                    {{ chip(row).text }}
                  </span>
                </td>
                <td>
                  <router-link class="linkish" data-testid="PAR-DETAIL" :to="`/p/reports/${row.id}`">详情</router-link>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="hint">列表不做列拖拽/批删。无改分入口。</p>
      </template>
    </div>
  </EduShell>
</template>
