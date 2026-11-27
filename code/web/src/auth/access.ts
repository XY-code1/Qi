import { clearEduMeCache, eduMe, type EduMe } from '../api/edu'

const PUBLIC_PATHS = new Set(['/login', '/register'])

export function isFullNav(role: EduMe['role']) {
  return role === 'ops'
}

export function canEnterStudentUi(role: EduMe['role']) {
  return role === 'student' || role === 'ops'
}

export function canEnterParentUi(role: EduMe['role']) {
  return role === 'parent' || role === 'ops'
}

export function homeFor(me: Pick<EduMe, 'role' | 'bound'>): string {
  if (me.role === 'ops') return '/'
  if (me.role === 'student') return '/s/home'
  if (me.role === 'parent') return me.bound ? '/p/reports' : '/bind'
  return '/login'
}

export function canAccess(me: Pick<EduMe, 'role' | 'bound'>, path: string): boolean {
  if (me.role === 'ops') return true
  if (me.role === 'student') {
    return path.startsWith('/s/') || path.startsWith('/dev/')
  }
  if (me.role === 'parent') {
    return path === '/bind' || path.startsWith('/p/')
  }
  return false
}

export function isPublicPath(path: string) {
  return PUBLIC_PATHS.has(path)
}

export async function resolveSession() {
  return eduMe()
}

export function dropSessionCache() {
  clearEduMeCache()
}
