<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { EduApiError, eduRegisterParent } from '../../api/edu'
import EduShell from '../../components/edu/EduShell.vue'

const router = useRouter()
const login = ref('')
const password = ref('')
const agree = ref(false)
const error = ref('')
const loading = ref(false)

const canSubmit = computed(() => agree.value && login.value.trim() && password.value.length >= 6)

async function submit() {
  if (!agree.value) {
    error.value = '请勾选同意后再创建（默认不勾）'
    return
  }
  loading.value = true
  error.value = ''
  try {
    await eduRegisterParent(login.value.trim(), password.value, true)
    await router.replace('/bind')
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '注册失败'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <EduShell subtitle="CONSENT">
    <div class="panel">
      <h1 class="page">创建家长账号</h1>
      <p class="sub">使用前须同意记录学习对话用于学情报告。</p>
      <div class="field">
        <label>账号</label>
        <input data-testid="REG-ID" v-model="login" placeholder="手机号或邮箱" autocomplete="username" />
      </div>
      <div class="field">
        <label>密码</label>
        <input data-testid="REG-PW" v-model="password" type="password" autocomplete="new-password" />
      </div>
      <label class="check">
        <input data-testid="REG-AGREE" v-model="agree" type="checkbox" />
        <span>我已阅读并同意：孩子的上课转写与作答将用于生成家长报告，不会用于人脸鉴定。</span>
      </label>
      <p v-if="error" class="err">{{ error }}</p>
      <button
        class="btn primary"
        data-testid="REG-SUBMIT"
        :disabled="!canSubmit || loading"
        :style="canSubmit ? undefined : { opacity: 0.45 }"
        @click="submit"
      >
        创建家长账号
      </button>
    </div>
  </EduShell>
</template>
