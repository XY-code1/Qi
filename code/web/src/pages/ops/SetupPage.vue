<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchBootstrap, saveOpsSetup, setToken, type BootstrapInfo } from '../../api/client'
import { eduLogout } from '../../api/edu'
import FieldHint from '../../components/FieldHint.vue'
import OpsRail from '../../components/OpsRail.vue'

type SetupTab = 'vidu' | 'token' | 'public' | 'openai' | 'memory'
const TABS: { id: SetupTab; label: string }[] = [
  { id: 'vidu', label: '上游密钥' },
  { id: 'token', label: '访问口令' },
  { id: 'public', label: '音色克隆' },
  { id: 'openai', label: '文字聊天' },
  { id: 'memory', label: '长期记忆' },
]

const route = useRoute()
const router = useRouter()
const bootstrap = ref<BootstrapInfo | null>(null)
const busy = ref(false)
const errorText = ref('')
const okText = ref('')
const copied = ref(false)

const viduKey = ref('')
const accessToken = ref('')
const clearAccessToken = ref(false)
const publicBaseUrl = ref('')
const clearPublicBaseUrl = ref(false)
const openaiBaseUrl = ref('')
const openaiApiKey = ref('')
const openaiModel = ref('')

const tab = computed<SetupTab>(() => {
  const raw = String(route.query.tab || 'vidu')
  return TABS.some(item => item.id === raw) ? (raw as SetupTab) : 'vidu'
})

const origin = computed(() => (typeof window !== 'undefined' ? window.location.origin : ''))
const tabHref = computed(() => `${origin.value}/setup?tab=${tab.value}`)
const items = computed(() => bootstrap.value?.setup || [])

function itemReady(id: SetupTab) {
  const fromApi = items.value.find(item => item.id === id)
  if (fromApi) return fromApi.ready
  if (id === 'vidu') return Boolean(bootstrap.value?.providerConfigured)
  if (id === 'token') return Boolean(bootstrap.value?.authRequired)
  if (id === 'public') return Boolean(bootstrap.value?.cloneEnabled)
  return Boolean(bootstrap.value?.chatEnabled || bootstrap.value?.memorySummaryReady)
}

function itemHint(id: SetupTab) {
  return items.value.find(item => item.id === id)?.hint || ''
}

onMounted(async () => {
  window.addEventListener('dhl:unauthorized', handleUnauthorized)
  try {
    bootstrap.value = await fetchBootstrap()
  } catch {
    bootstrap.value = null
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('dhl:unauthorized', handleUnauthorized)
})

function handleUnauthorized() {
  void logout()
}

async function logout() {
  await eduLogout().catch(() => undefined)
  await router.replace('/login')
}

function goHome(panel?: string) {
  void router.push(panel ? { path: '/', query: { panel } } : '/')
}

function selectTab(next: SetupTab) {
  errorText.value = ''
  okText.value = ''
  copied.value = false
  void router.replace({ path: '/setup', query: { tab: next } })
}

watch(tab, () => {
  errorText.value = ''
  okText.value = ''
})

async function copyHref() {
  try {
    await navigator.clipboard.writeText(tabHref.value)
    copied.value = true
    window.setTimeout(() => {
      copied.value = false
    }, 1600)
  } catch {
    copied.value = false
  }
}

async function submit() {
  busy.value = true
  errorText.value = ''
  okText.value = ''
  const body: Record<string, unknown> = {}
  if (tab.value === 'vidu' && viduKey.value.trim()) body.VIDU_API_KEY = viduKey.value.trim()
  if (tab.value === 'token') {
    if (clearAccessToken.value) body.clearAccessToken = true
    else if (accessToken.value.trim()) body.ACCESS_TOKEN = accessToken.value.trim()
  }
  if (tab.value === 'public') {
    if (clearPublicBaseUrl.value) body.clearPublicBaseUrl = true
    else if (publicBaseUrl.value.trim()) body.PUBLIC_BASE_URL = publicBaseUrl.value.trim()
  }
  if (tab.value === 'openai' || tab.value === 'memory') {
    if (openaiBaseUrl.value.trim()) body.OPENAI_BASE_URL = openaiBaseUrl.value.trim()
    if (openaiApiKey.value.trim()) body.OPENAI_API_KEY = openaiApiKey.value.trim()
    if (openaiModel.value.trim()) body.OPENAI_MODEL = openaiModel.value.trim()
  }
  try {
    const result = await saveOpsSetup(body)
    if (tab.value === 'token' && accessToken.value.trim() && !clearAccessToken.value) setToken(accessToken.value.trim())
    if (tab.value === 'token' && clearAccessToken.value) setToken('')
    const next = await fetchBootstrap()
    bootstrap.value = { ...next, ...result, setup: result.setup || next.setup }
    viduKey.value = ''
    accessToken.value = ''
    openaiApiKey.value = ''
    clearAccessToken.value = false
    clearPublicBaseUrl.value = false
    okText.value = '已写入并立即生效。密钥不会回显。'
  } catch (error: any) {
    errorText.value = error?.message || '保存失败'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="shell setup-full" data-testid="OPS-SETUP">
    <header class="hud">
      <div class="brand">
        <div class="brand-mark" />
        <div>
          AETHER LINK
          <div class="brand-sub">SERVICE SETUP</div>
        </div>
        <span v-if="bootstrap" class="badge">{{ bootstrap.providerLabel }}</span>
      </div>
      <div class="hud-right">
        <a class="badge hud-link" href="/" @click.prevent="goHome()">返回通话</a>
        <button class="badge hud-link" type="button" data-testid="OPS-LOGOUT" @click="logout">退出</button>
        <a
          class="badge hud-link"
          href="https://platform.vidu.com/docs/api-reference/digital-human/realtime-avatar-standard"
          target="_blank"
          rel="noopener noreferrer"
        >API 文档</a>
      </div>
    </header>

    <OpsRail active="setup" />

    <main class="setup-main">
      <div class="setup-canvas">
        <div class="setup-head">
          <h1>服务配置</h1>
          <p class="hint">与启动横幅同一组开关。每一类配置单独一个页签；密钥只写不读，留空保持原值。</p>
        </div>

        <div class="setup-tabs" data-testid="OPS-TABS" role="tablist">
          <button
            v-for="item in TABS"
            :key="item.id"
            type="button"
            role="tab"
            :data-testid="`OPS-TAB-${item.id}`"
            :class="{ on: tab === item.id }"
            :aria-selected="tab === item.id"
            @click="selectTab(item.id)"
          >
            <span class="chip" :class="itemReady(item.id) ? 'ok' : 'warn'">{{ itemReady(item.id) ? '就绪' : '待配' }}</span>
            {{ item.label }}
          </button>
        </div>

        <section class="setup-sheet card" :data-testid="`OPS-ITEM-${tab}`">
          <div class="setup-direct">
            <span class="setup-url-label">本页直达</span>
            <a class="setup-url" :href="tabHref">{{ tabHref }}</a>
            <button type="button" class="btn small" @click="copyHref">{{ copied ? '已复制' : '复制' }}</button>
          </div>

          <div class="setup-body">
            <template v-if="tab === 'vidu'">
              <div class="setup-lede">
                <div class="card-title">
                  上游密钥
                  <span class="chip" :class="itemReady('vidu') ? 'ok' : 'err'">{{ itemReady('vidu') ? '已配置' : '未配置' }}</span>
                </div>
                <p class="card-sub">创建真实通话所必须。对应 <code>VIDU_API_KEY</code>。{{ itemHint('vidu') }}</p>
              </div>
              <div class="setup-fields">
                <div class="field">
                  <FieldHint label="VIDU_API_KEY" mono tooltip="只写不读，留空保持原密钥" detail="不会在页面或接口回显明文。" />
                  <input v-model="viduKey" class="input" type="password" autocomplete="off" placeholder="留空保持原值" />
                </div>
              </div>
            </template>

            <template v-else-if="tab === 'token'">
              <div class="setup-lede">
                <div class="card-title">
                  访问口令
                  <span class="chip" :class="itemReady('token') ? 'ok' : 'warn'">{{ itemReady('token') ? '已开启' : '未开启（完全开放）' }}</span>
                </div>
                <p class="card-sub">机器调用用的 Bearer。人员请走 <code>/login</code>。空口令时 API 仍匿名（F-016）。</p>
              </div>
              <div class="setup-fields">
                <div class="field">
                  <label>新口令</label>
                  <input v-model="accessToken" class="input" type="password" autocomplete="off" placeholder="留空保持原值" :disabled="clearAccessToken" />
                </div>
                <label class="setup-check">
                  <input v-model="clearAccessToken" type="checkbox" />
                  关闭访问口令（完全开放）
                </label>
              </div>
            </template>

            <template v-else-if="tab === 'public'">
              <div class="setup-lede">
                <div class="card-title">
                  音色克隆
                  <span class="chip" :class="itemReady('public') ? 'ok' : 'warn'">{{ itemReady('public') ? '已开启' : '未开启' }}</span>
                </div>
                <p class="card-sub">上游要能拉取本机上传的参考音频，需公网或穿透地址。官方音色不依赖此项。</p>
              </div>
              <div class="setup-fields">
                <div class="field">
                  <FieldHint
                    label="PUBLIC_BASE_URL"
                    mono
                    tooltip="本服务可被上游访问的根地址"
                    detail="本机调试示例：http://127.0.0.1:8787（仅当上游能访问该地址时有效）。"
                  />
                  <input v-model="publicBaseUrl" class="input" type="url" placeholder="https://your-host.example" :disabled="clearPublicBaseUrl" />
                </div>
                <label class="setup-check">
                  <input v-model="clearPublicBaseUrl" type="checkbox" />
                  关闭公网地址（禁用克隆提交）
                </label>
              </div>
            </template>

            <template v-else-if="tab === 'openai'">
              <div class="setup-lede">
                <div class="card-title">
                  文字聊天
                  <span class="chip" :class="itemReady('openai') ? 'ok' : 'warn'">{{ itemReady('openai') ? '已开启' : '待配置 OPENAI_*' }}</span>
                </div>
                <p class="card-sub">联系人文字聊天使用兼容 OpenAI 的接口。未配置时联系人页隐藏「聊天」。</p>
              </div>
              <div class="setup-fields">
                <div class="field">
                  <label>OPENAI_BASE_URL</label>
                  <input v-model="openaiBaseUrl" class="input" type="url" placeholder="https://api.openai.com/v1" />
                </div>
                <div class="field">
                  <label>OPENAI_API_KEY</label>
                  <input v-model="openaiApiKey" class="input" type="password" autocomplete="off" placeholder="留空保持原值" />
                </div>
                <div class="field">
                  <label>OPENAI_MODEL</label>
                  <input v-model="openaiModel" class="input" placeholder="gpt-4o-mini" />
                </div>
              </div>
            </template>

            <template v-else>
              <div class="setup-lede">
                <div class="card-title">
                  长期记忆
                  <span class="chip" :class="itemReady('memory') ? 'ok' : 'warn'">{{ itemReady('memory') ? '摘要可用' : '摘要待配置' }}</span>
                </div>
                <p class="card-sub">对话落库已经启用，不依赖本页。摘要融合与文字聊天共用 <code>OPENAI_*</code>。</p>
                <div class="notice">关掉通话抽屉里的「记忆功能总开关」= 无痕：不落库、不摘要、不注入。</div>
              </div>
              <div class="setup-fields">
                <div class="field">
                  <label>OPENAI_BASE_URL</label>
                  <input v-model="openaiBaseUrl" class="input" type="url" placeholder="https://api.openai.com/v1" />
                </div>
                <div class="field">
                  <label>OPENAI_API_KEY</label>
                  <input v-model="openaiApiKey" class="input" type="password" autocomplete="off" placeholder="留空保持原值" />
                </div>
                <div class="field">
                  <label>OPENAI_MODEL</label>
                  <input v-model="openaiModel" class="input" placeholder="gpt-4o-mini" />
                </div>
              </div>
            </template>
          </div>

          <div v-if="errorText" class="fault">{{ errorText }}</div>
          <div v-if="okText" class="oknote">{{ okText }}</div>
          <button class="btn primary setup-save" type="button" data-testid="OPS-SETUP-SAVE" :disabled="busy" @click="submit">
            {{ busy ? '写入中…' : '保存本页并立即生效' }}
          </button>
        </section>
      </div>
    </main>
  </div>
</template>
