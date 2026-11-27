<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { EduApiError, eduApi } from '../../api/edu'
import EduShell from '../../components/edu/EduShell.vue'

const router = useRouter()
const fileName = ref('')
const csv = ref('')
const error = ref('')
const ok = ref('')
const loading = ref(false)

async function downloadTemplate() {
  const res = await fetch('/api/edu/import/template', { credentials: 'include' })
  if (!res.ok) {
    error.value = '无法下载模板'
    return
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'edu-import-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

function onFile(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  error.value = ''
  ok.value = ''
  if (!file) {
    fileName.value = ''
    csv.value = ''
    return
  }
  fileName.value = file.name
  const reader = new FileReader()
  reader.onload = () => {
    csv.value = String(reader.result || '')
  }
  reader.readAsText(file, 'utf-8')
}

async function go() {
  if (!csv.value.trim()) {
    error.value = '请选择文件'
    return
  }
  loading.value = true
  error.value = ''
  ok.value = ''
  try {
    const result = await eduApi<{ n: number }>('/api/edu/import', { body: { csv: csv.value } })
    ok.value = `导入成功 ${result.n} 题`
  } catch (err) {
    error.value = err instanceof EduApiError ? err.message : '导入失败'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <EduShell subtitle="IMPORT" rail="parent">
    <template #hud-right>
      <router-link class="linkish" to="/p/reports">← 家长台</router-link>
    </template>
    <div class="ed-main" style="max-width:640px">
      <h1 class="page">导入题包</h1>
      <p class="sub">必填列：学科、年级、知识点、题干、答案、解析。缺列则全部拒绝。</p>
      <p>
        <a class="linkish" data-testid="IMP-TPL" href="#" @click.prevent="downloadTemplate">下载模板.csv</a>
      </p>
      <div class="field">
        <label>选择文件</label>
        <input data-testid="IMP-FILE" type="file" accept=".csv,text/csv" @change="onFile" />
        <p v-if="fileName" class="hint">{{ fileName }}</p>
      </div>
      <div v-if="error" class="banner fault">导入失败：{{ error }}。未写入任何题目。</div>
      <div v-if="ok" class="banner" style="border-color: rgba(0, 255, 198, 0.35)">{{ ok }}</div>
      <button class="btn primary" data-testid="IMP-GO" :disabled="loading" @click="go">导入</button>
      <p>
        <button class="linkish" type="button" @click="router.push('/p/reports')">返回</button>
      </p>
    </div>
  </EduShell>
</template>
