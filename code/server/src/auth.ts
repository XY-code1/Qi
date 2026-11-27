import type { NextFunction, Request, Response } from 'express'
import { loadConfig } from './config'
import type { DB } from './db'
import { DEFAULT_USER } from './db'
import { loadEduUser } from './edu/session'

/** 当前请求所属用户。单租户版恒为 'local'，鉴权只区分「是否持有效访问口令」。 */
export function requestUser(_req: Request): string {
  return DEFAULT_USER
}

export function tokenValid(req: Request): boolean {
  const expected = loadConfig().accessToken
  if (!expected) return true
  const auth = req.headers.authorization || ''
  if (!auth.startsWith('Bearer ')) return false
  const provided = auth.slice(7).trim()
  if (provided.length !== expected.length) return false
  // 常量时间比较，避免时序侧信道
  let diff = 0
  for (let i = 0; i < expected.length; i += 1) diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i)
  return diff === 0
}

/** ACCESS_TOKEN 空则 API 匿名（F-016）。非空时 Bearer 或运维会话均可。 */
export function requireAuth(db: DB) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (tokenValid(req)) {
      next()
      return
    }
    const user = loadEduUser(db, req)
    if (user?.role === 'ops') {
      req.eduUser = user
      next()
      return
    }
    res.status(401).json({ success: false, message: '未登录或访问口令无效' })
  }
}
