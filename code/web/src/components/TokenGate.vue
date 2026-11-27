<script setup lang="ts">
import { ref } from 'vue'
import { api, getToken, setToken } from '../api/client'

const emit = defineEmits<{ (e: 'unlocked'): void }>()

const token = ref(getToken())
const errorText = ref('')
const checking = ref(false)

async function unlock() {
  errorText.value = ''
  const value = token.value.trim()
  if (!value) {
    errorText.value = '请输入访问口令'
    return
  }
  checking.value = true
  const previous = getToken()
  setToken(value)
  try {
    await api('/api/live/sessions?limit=1')
    emit('unlocked')
  } catch (error: any) {
    setToken(previous)
    errorText.value = error?.message || '口令校验失败'
  } finally {
    checking.value = false
  }
}
</script>

<template>
  <div class="gate">
    <div class="gate-card">
      <div class="brand-mark" style="margin:0 auto" />
      <h1>ACCESS LOCK</h1>
      <p>服务端已设置 <code>ACCESS_TOKEN</code>。<br />输入部署口令后进入 Aether Link。</p>
      <div class="field">
        <input
          v-model="token"
          type="password"
          placeholder="访问口令"
          autocomplete="current-password"
          style="text-align:center"
          @keydown.enter="unlock"
        />
      </div>
      <div v-if="errorText" class="fault">{{ errorText }}</div>
      <button class="btn primary" :disabled="checking" @click="unlock">
        {{ checking ? '校验中…' : '进入' }}
      </button>
    </div>
  </div>
</template>
