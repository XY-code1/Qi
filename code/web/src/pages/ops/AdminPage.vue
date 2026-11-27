<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { EduApiError, eduAdminUsers, eduCreateOps, eduLogout, type EduRole } from '../../api/edu'
import OpsRail from '../../components/OpsRail.vue'

type AdminUser = {
  id: string
  login: string
  role: EduRole
  grade: string | null
  createdAt: number
}

const ROLE_LABEL: Record<EduRole, string> = { ops: '运维', parent: '家长', student: '学生' }
const GRADE_LABEL: Record<string, string> = { '7': '七年级', '8': '八年级', '9': '九年级' }

const router = useRouter()
const users = ref<AdminUser[]>([])
const login = ref('')
const password = ref('')
const errorText = ref('')
const okText = ref('')
const busy = ref(false)

onMounted(() => {
  void loadUsers()
})

async function loadUsers() {
  users.value = await eduAdminUsers()
}

function formatTime(ms: number) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

async function createOps() {
  if (!login.value.trim() || password.value.length < 6) return
  busy.value = true
  errorText.value = ''
  okText.value = ''
  try {
    await eduCreateOps(login.value.trim(), password.value)
    login.value = ''
    password.value = ''
    okText.value = '已创建运维账号'
    await loadUsers()
  } catch (err) {
    errorText.value = err instanceof EduApiError ? err.message : '创建失败'
  } finally {
    busy.value = false
  }
}

async function logout() {
  await eduLogout().catch(() => undefined)
  await router.replace('/login')
}
</script>

<template>
  <div class="shell setup-full" data-testid="OPS-ADMIN">
    <header class="hud">
      <div class="brand">
        <div class="brand-mark" />
        <div>
          AETHER LINK
          <div class="brand-sub">ACCESS CONTROL</div>
        </div>
        <span class="badge">OPS</span>
      </div>
      <div class="hud-right">
        <a class="badge hud-link" href="/" @click.prevent="router.push('/')">返回通话</a>
        <button class="badge hud-link" type="button" data-testid="OPS-LOGOUT" @click="logout">退出</button>
      </div>
    </header>

    <OpsRail active="admin" />

    <main class="setup-main">
      <div class="setup-canvas">
        <div class="setup-head">
          <h1>权限管理</h1>
          <p class="hint">全站只此一套账号。运维可建运维号；家长自行注册；学生由家长创建。</p>
        </div>
        <div class="admin-grid">
          <section class="card setup-sheet">
            <div class="card-title">账号</div>
            <div class="table-wrap">
              <table class="table" data-testid="ADMIN-USERS">
                <thead>
                  <tr>
                    <th>账号</th>
                    <th>角色</th>
                    <th>年级</th>
                    <th>创建</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in users" :key="row.id">
                    <td>{{ row.login }}</td>
                    <td><span class="chip" :class="row.role">{{ ROLE_LABEL[row.role] }}</span></td>
                    <td>{{ row.grade ? GRADE_LABEL[row.grade] || row.grade : '—' }}</td>
                    <td>{{ formatTime(row.createdAt) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section class="card setup-sheet">
            <div class="card-title">新建运维</div>
            <p class="card-sub">不能从这里开家长/学生号，避免绕过绑定与同意。</p>
            <div class="field">
              <label>账号</label>
              <input data-testid="ADMIN-NEW-ID" v-model="login" autocomplete="off" />
            </div>
            <div class="field">
              <label>密码</label>
              <input data-testid="ADMIN-NEW-PW" v-model="password" type="password" autocomplete="new-password" />
            </div>
            <p v-if="errorText" class="fault">{{ errorText }}</p>
            <p v-if="okText" class="oknote">{{ okText }}</p>
            <button
              class="btn primary"
              data-testid="ADMIN-CREATE"
              type="button"
              :disabled="busy || !login.trim() || password.length < 6"
              @click="createOps"
            >
              {{ busy ? '创建中…' : '创建运维账号' }}
            </button>
          </section>
        </div>
      </div>
    </main>
  </div>
</template>
