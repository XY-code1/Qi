import { createRouter, createWebHistory } from 'vue-router'
import { canAccess, homeFor, isPublicPath } from './auth/access'
import { eduMe } from './api/edu'
import OpsApp from './App.vue'
import AdminPage from './pages/ops/AdminPage.vue'
import SetupPage from './pages/ops/SetupPage.vue'
import BindPage from './pages/edu/BindPage.vue'
import ImportPage from './pages/edu/ImportPage.vue'
import LoginPage from './pages/edu/LoginPage.vue'
import ParentBusyPage from './pages/edu/ParentBusyPage.vue'
import ParentConsultPage from './pages/edu/ParentConsultPage.vue'
import ParentHomePage from './pages/edu/ParentHomePage.vue'
import ParentReportPage from './pages/edu/ParentReportPage.vue'
import RegisterPage from './pages/edu/RegisterPage.vue'
import ClassPage from './pages/edu/ClassPage.vue'
import RoomSpikePage from './pages/edu/RoomSpikePage.vue'
import DiagPage from './pages/edu/DiagPage.vue'
import StudentHomePage from './pages/edu/StudentHomePage.vue'
import WeekPage from './pages/edu/WeekPage.vue'
import WrongBookPage from './pages/edu/WrongBookPage.vue'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      component: OpsApp,
      beforeEnter: to => {
        if (String(to.query.panel || '') !== 'setup') return true
        const focus = String(to.query.focus || 'vidu')
        const tab = ['vidu', 'token', 'public', 'openai', 'memory'].includes(focus) ? focus : 'vidu'
        return { path: '/setup', query: { tab } }
      },
    },
    { path: '/setup', component: SetupPage },
    { path: '/admin', component: AdminPage },
    { path: '/login', component: LoginPage },
    { path: '/register', component: RegisterPage },
    { path: '/bind', component: BindPage },
    { path: '/s/home', component: StudentHomePage },
    { path: '/s/diag', component: DiagPage },
    { path: '/s/week', component: WeekPage },
    { path: '/s/wrong', component: WrongBookPage },
    { path: '/s/class/:id', component: ClassPage },
    ...(import.meta.env.PROD ? [] : [{ path: '/dev/room-spike', component: RoomSpikePage }]),
    { path: '/p/reports', component: ParentHomePage },
    { path: '/p/reports/:id', component: ParentReportPage },
    { path: '/p/ask/:id', component: ParentConsultPage },
    { path: '/p/busy', component: ParentBusyPage },
    { path: '/p/import', component: ImportPage },
  ],
})

router.beforeEach(async to => {
  if (isPublicPath(to.path)) {
    try {
      const me = await eduMe()
      return homeFor(me)
    } catch {
      return true
    }
  }
  try {
    const me = await eduMe()
    if (canAccess(me, to.path)) return true
    return homeFor(me)
  } catch {
    return { path: '/login', query: to.path === '/' ? {} : { redirect: to.fullPath } }
  }
})
