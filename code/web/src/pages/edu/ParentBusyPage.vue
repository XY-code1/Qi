<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { eduMe } from '../../api/edu'
import { canEnterParentUi, homeFor } from '../../auth/access'
import EduShell from '../../components/edu/EduShell.vue'

const router = useRouter()

onMounted(async () => {
  try {
    const me = await eduMe()
    if (!canEnterParentUi(me.role)) await router.replace(homeFor(me))
  } catch {
    await router.replace('/login')
  }
})
</script>

<template>
  <EduShell subtitle="PARENT" rail="parent">
    <div class="ed-main" style="max-width:560px">
      <div class="banner warn" data-testid="S-ORCH-BUSY">
        孩子正在上课。不能加入同一场直播。下课后可再问老师。
      </div>
      <router-link class="btn" to="/p/reports">返回报告台</router-link>
    </div>
  </EduShell>
</template>
