<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { EduApiError, eduLogin, eduMe } from '../../api/edu'
import { canAccess, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const router = useRouter()
const route = useRoute()
const login = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  if (!login.value.trim() || !password.value) return
  loading.value = true
  error.value = ''
  try {
    await eduLogin(login.value.trim(), password.value)
    const me = await eduMe(true)
    const redirect = String(route.query.redirect || '')
    if (redirect.startsWith('/') && canAccess(me, redirect.split('?')[0] || redirect)) {
      await router.replace(redirect)
      return
    }
    await router.replace(homeFor(me))
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '登录失败'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <EduShell brand="AETHER LINK" subtitle="SYSTEM LOGIN" pill="AUTH">
    <div class="panel" data-testid="LOGIN-PANEL">
      <h1 class="page">登录</h1>
      <p class="sub">一套账号、一套导航。登录后可进数字人通话和教学课堂。</p>
      <div class="field">
        <label>账号</label>
        <input data-testid="LOGIN-ID" v-model="login" autocomplete="username" />
      </div>
      <div class="field">
        <label>密码</label>
        <input data-testid="LOGIN-PW" v-model="password" type="password" autocomplete="current-password" @keyup.enter="submit" />
      </div>
      <p v-if="error" class="err">{{ error }}</p>
      <button
        class="btn primary"
        data-testid="LOGIN-SUBMIT"
        :disabled="loading || !login.trim() || !password"
        @click="submit"
      >
        登录
      </button>
      <p class="hint" style="margin-top:14px">
        <router-link class="linkish" data-testid="LOGIN-TO-REG" to="/register">家长注册</router-link>
        · 学生无账号请让家长创建
      </p>
    </div>
  </EduShell>
</template>
