<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  EduApiError,
  eduMe,
  eduRetryWrong,
  eduWrongBook,
  type EduWrongItem,
} from '../../api/edu'
import { canEnterStudentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const LETTERS = ['A', 'B', 'C', 'D']
const router = useRouter()
const q = ref('')
const items = ref<EduWrongItem[]>([])
const loaded = ref(false)
const error = ref('')
const retrying = ref<EduWrongItem | null>(null)
const picked = ref('')
const retryMsg = ref('')

const empty = computed(() => loaded.value && items.value.length === 0 && !q.value)

onMounted(async () => {
  try {
    const me = await eduMe()
    if (!canEnterStudentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    await load()
  } catch {
    await router.replace('/login')
  }
})

async function load() {
  const data = await eduWrongBook(q.value)
  items.value = data.items
  loaded.value = true
}

async function submitRetry() {
  if (!retrying.value || !picked.value) return
  error.value = ''
  try {
    const data = await eduRetryWrong(retrying.value.questionId, picked.value)
    retryMsg.value = data.correct ? '答对了，已从错题本移出。' : '还不对，标准答案仍来自题库。'
    if (data.correct) {
      retrying.value = null
      picked.value = ''
      await load()
    }
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '重练失败'
  }
}
</script>

<template>
  <EduShell :subtitle="retrying ? `RETRY · 题库 #${retrying.questionId}` : 'WRONG BOOK'" rail="edu">
    <template #hud-right>
      <router-link class="linkish" to="/s/home">今日</router-link>
    </template>
    <div class="ed-main" :style="retrying ? { maxWidth: '720px' } : undefined">
      <template v-if="retrying">
        <h1 class="page">重练 · {{ retrying.kpTitle }}</h1>
        <p class="sub">原题。标准答案仍来自题库。</p>
        <div class="banner" data-testid="WRONG-RETRY">
          <p>{{ retrying.question?.stem }}</p>
          <div class="choices">
            <label v-for="(choice, idx) in retrying.question?.choices || []" :key="choice">
              <input v-model="picked" type="radio" name="q" :value="choice" />
              {{ LETTERS[idx] }}. {{ choice }}
            </label>
          </div>
          <button class="btn primary" data-testid="WRONG-RETRY-GO" :disabled="!picked" @click="submitRetry">提交</button>
          <p v-if="retryMsg" class="hint">{{ retryMsg }}</p>
          <p v-if="error" class="err">{{ error }}</p>
        </div>
        <button class="linkish" type="button" @click="retrying = null; picked = ''; retryMsg = ''">返回错题本</button>
      </template>

      <template v-else>
        <h1 class="page">错题本</h1>
        <p class="sub">来自诊断和课中判错。重练只用库内原题或同点变式，没有「AI 出一道类似题」。</p>
        <div v-if="empty" class="empty" data-testid="WRONG-EMPTY">
          <p>还没有错题。</p>
          <router-link class="btn" to="/s/home">回今日任务</router-link>
        </div>
        <template v-else>
          <div class="toolbar">
            <input
              v-model="q"
              class="search"
              data-testid="WRONG-SEARCH"
              placeholder="搜索知识点…"
              @change="load"
              @keydown.enter="load"
            />
            <span class="hint">未订正 {{ items.length }} · 已订正不在本页默认列表</span>
          </div>
          <table class="table" data-testid="WRONG-LIST">
            <thead>
              <tr>
                <th>#</th>
                <th>科目</th>
                <th>知识点</th>
                <th>来源</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in items" :key="row.id">
                <td>{{ row.seq }}</td>
                <td>{{ row.subject }}</td>
                <td>{{ row.kpTitle }}</td>
                <td>{{ row.sourceLabel }}</td>
                <td>
                  <button class="linkish" type="button" data-testid="WRONG-RETRY-OPEN" @click="retrying = row; picked = ''; retryMsg = ''">
                    重练
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </template>
      </template>
    </div>
  </EduShell>
</template>
