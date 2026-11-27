<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { EduApiError, eduBindByCode, eduCreateStudent, eduLogout, eduMe } from '../../api/edu'
import { canEnterParentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const router = useRouter()
const login = ref('')
const password = ref('')
const grade = ref('7')
const code = ref('')
const error = ref('')
const loading = ref(false)
const alreadyBound = ref(false)

onMounted(async () => {
  try {
    const me = await eduMe()
    if (!canEnterParentUi(me.role)) {
      await router.replace(homeFor(me))
      return
    }
    alreadyBound.value = me.bound
    if (me.bound) await router.replace('/p/reports')
  } catch {
    await router.replace('/login')
  }
})

async function createChild() {
  loading.value = true
  error.value = ''
  try {
    await eduCreateStudent(login.value.trim(), password.value, grade.value)
    await router.replace('/p/reports')
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '绑定失败'
  } finally {
    loading.value = false
  }
}

async function bindCode() {
  if (!code.value.trim()) return
  loading.value = true
  error.value = ''
  try {
    await eduBindByCode(code.value.trim())
    await router.replace('/p/reports')
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '绑定失败'
  } finally {
    loading.value = false
  }
}

async function logout() {
  await eduLogout().catch(() => undefined)
  await router.replace('/login')
}
</script>

<template>
  <EduShell subtitle="BIND 1:1" rail="parent">
    <template #hud-right>
      <button class="linkish" type="button" data-testid="PAR-LOGOUT" @click="logout">退出</button>
    </template>
    <div class="ed-main" style="max-width:640px">
      <h1 class="page">绑定孩子</h1>
      <p class="sub">本期一个家长只能绑定一个学生。</p>
      <div class="subj">
        <h3>创建孩子账号</h3>
        <div class="field">
          <label>学生登录名</label>
          <input data-testid="BIND-ID" v-model="login" />
        </div>
        <div class="field">
          <label>初始密码</label>
          <input data-testid="BIND-PW" v-model="password" type="password" />
        </div>
        <div class="field">
          <label>年级</label>
          <select data-testid="BIND-GRADE" v-model="grade">
            <option value="7">七年级</option>
            <option value="8">八年级</option>
            <option value="9">九年级</option>
          </select>
        </div>
        <button class="btn primary" data-testid="BIND-CREATE" :disabled="loading" @click="createChild">创建并绑定</button>
      </div>
      <div class="subj" style="margin-top:16px">
        <h3>或用邀请码绑定</h3>
        <div class="field" data-testid="BIND-CODE">
          <label>邀请码</label>
          <input data-testid="BIND-CODE-INPUT" v-model="code" placeholder="8 位码" />
        </div>
        <button class="btn" data-testid="BIND-CODE-GO" :disabled="loading || !code.trim()" @click="bindCode">绑定已有学生</button>
      </div>
      <div class="banner warn">再加一个孩子：本期仅支持一个孩子（按钮禁用）。</div>
      <button class="btn" data-testid="BIND-SECOND" disabled>再加一个孩子</button>
      <p v-if="error" class="err">{{ error }}</p>
    </div>
  </EduShell>
</template>
