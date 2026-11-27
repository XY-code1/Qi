<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'

defineProps<{
  active: 'call' | 'voices' | 'contacts' | 'history' | 'setup' | 'admin' | 'edu' | 'parent'
}>()

const emit = defineEmits<{
  (e: 'panel', value: 'call' | 'voices' | 'contacts' | 'history'): void
}>()

const route = useRoute()
const router = useRouter()

function goOps(panel: 'call' | 'voices' | 'contacts' | 'history') {
  if (route.path === '/') {
    emit('panel', panel)
    return
  }
  void router.push(panel === 'call' ? '/' : { path: '/', query: { panel } })
}

function goEdu() {
  void router.push('/s/home')
}

function goParent() {
  void router.push('/p/reports')
}

function goAdmin() {
  void router.push('/admin')
}

function goSetup() {
  void router.push('/setup')
}
</script>

<template>
  <nav class="rail">
    <button type="button" :class="{ active: active === 'call' }" @click="goOps('call')">通话</button>
    <button type="button" :class="{ active: active === 'voices' }" @click="goOps('voices')">音色</button>
    <button type="button" :class="{ active: active === 'contacts' }" @click="goOps('contacts')">联系人</button>
    <button type="button" :class="{ active: active === 'history' }" @click="goOps('history')">历史</button>
    <div class="rail-gap" aria-hidden="true" />
    <button data-testid="NAV-EDU" type="button" :class="{ active: active === 'edu' }" title="启明老师 · 课堂" @click="goEdu">教育</button>
    <button data-testid="NAV-PARENT" type="button" :class="{ active: active === 'parent' }" title="家长报告台" @click="goParent">家长</button>
    <button data-testid="NAV-ADMIN" type="button" :class="{ active: active === 'admin' }" title="账号与权限" @click="goAdmin">权限</button>
    <button data-testid="NAV-SETUP" type="button" :class="{ active: active === 'setup' }" @click="goSetup">配置</button>
  </nav>
</template>
