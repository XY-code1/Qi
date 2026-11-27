import type { Request, Response } from 'express'

export const EDU_CODES = {
  ROLE_AGREE_REQUIRED: '请勾选同意后再创建',
  ROLE_BAD_CREDENTIALS: '账号或密码不正确',
  ROLE_SECOND_CHILD: '本期仅支持一个孩子',
  ROLE_LOGIN_TAKEN: '该账号已被使用',
  ROLE_UNBOUND: '请先绑定孩子',
  AUTHZ_DENIED: '没有权限',
  AUTHZ_UNAUTHENTICATED: '请先登录',
  ORCH_CONCURRENT_LESSON: '你已经在上课',
  ORCH_PARENT_CHILD_BUSY: '孩子正在上课',
  ORCH_NO_QUESTION: '本题库暂无练习题',
  ORCH_ANSWER_UNGROUNDED: '本题暂无标准答案',
  ORCH_PHASE_INVALID: '当前不能这样结束课程',
  ORCH_TOOL_FAIL: '教学工具暂时不可用',
  DH_UPSTREAM_UNCONFIGURED: '老师暂时无法上课',
  DH_SIGNAL_RETRY_EXHAUSTED: '连接失败，请回首页再开一节',
  DH_RTC_JOIN_FAIL: '无法加入课堂，请检查摄像头权限后重试',
  DH_TEMPLATE_MISSING: '教师形象未配置',
  DH_LIVE_CREATE_FAIL: '老师暂时无法上课',
  TUTOR_NO_PACK: '本科目内容尚未就绪',
  TUTOR_NO_QUESTION: '本题库暂无练习题',
  TUTOR_UNGROUNDED_ANSWER: '本题暂无标准答案',
  SAFE_HIT: '该话题不适合继续讨论',
  SAFE_FORBIDDEN: '该内容已被保护策略拦截',
  DIAG_REQUIRED: '请先完成摸底',
  DIAG_NO_PACK: '该年级内容包尚未就绪',
  DIAG_INSUFFICIENT_ITEMS: '本科目诊断卷未就绪',
  DIAG_IN_PROGRESS: '请先完成本次摸底',
  DIAG_SKIP_FORBIDDEN: '不能跳过摸底',
  DIAG_NOT_STUDENT: '没有权限',
  DIAG_UNGROUNDED: '诊断题缺少题库编号',
  DIAG_ALREADY_DONE: '本科目已经摸底，请去今日任务',
  GRAPH_NOT_FOUND: '没有找到知识树',
  GRAPH_CYCLE: '知识树依赖存在环',
  GRAPH_KP_NO_SCRIPT: '知识点缺少讲解文稿',
  GRAPH_KP_NO_ITEM: '知识点缺少练习题',
  CURR_BELOW_FLOOR: '本科目内容包未达开课下限',
  CURR_LLM_FILL_FORBIDDEN: '不能用模型现编标准答案凑包',
  MAST_NO_EVIDENCE: '掌握度只认作答记录',
  MAST_UNKNOWN_KP: '未知知识点',
  PATH_NO_DIAG: '请先完成摸底',
  PATH_ITEM_REQUIRED: '请从今日任务进入课堂',
  PATH_KP_MISMATCH: '本课知识点与计划不一致',
  PATH_MARKDOWN_FORBIDDEN: '学习路径必须落库',
  PATH_IN_LESSON_LOCKED: '上课中不能更换本课目标',
  QB2_LLM_VARIANT_FORBIDDEN: '重练必须使用题库题目',
  QB2_WRONG_KP: '题目不属于本课知识点',
  QB2_NO_ITEM: '本题库暂无练习题',
  TALK_PATH_CHANGE_FORBIDDEN: '这一问不能更换本课目标',
  TALK_CLASSIFY_LOW_CONF: '没听清，请再说一遍',
  TALK_UNGROUNDED_PREREQ: '这块还没有讲稿，我们先回到本课',
  ROOM_UNAVAILABLE: '教室暂时进不去，请回首页再开一节',
  ROOM_FAKE_FORBIDDEN: '不能用循环片代替教室',
  ROOM_PARENT_FORBIDDEN: '家长咨询不进入教室',
  BOARD_NO_SCRIPT: '本课没有板书脚本，先口头讲解',
  BOARD_OVERLAY_FORBIDDEN: '网页公式不能代替黑板上的字',
  BOARD_STEP_MISMATCH: '口播与当前板书步骤不一致',
  EVID_INSUFFICIENT: '还没有足够的证据，不能改学情',
  EVID_GUESS_FORBIDDEN: '不能凭猜测或口头「会了」改掌握',
  EVID_ASR_ALONE: '只有语音信号不能改掌握或路径',
  EVID_PATH_LOCKED: '上课中不能更换本课目标',
} as const

export type EduCode = keyof typeof EDU_CODES

const STATUS: Partial<Record<EduCode, number>> = {
  ROLE_AGREE_REQUIRED: 422,
  ROLE_BAD_CREDENTIALS: 401,
  ROLE_SECOND_CHILD: 409,
  ROLE_LOGIN_TAKEN: 409,
  ROLE_UNBOUND: 422,
  AUTHZ_DENIED: 403,
  AUTHZ_UNAUTHENTICATED: 401,
  ORCH_CONCURRENT_LESSON: 409,
  ORCH_PARENT_CHILD_BUSY: 409,
  ORCH_NO_QUESTION: 422,
  ORCH_ANSWER_UNGROUNDED: 422,
  ORCH_PHASE_INVALID: 409,
  TUTOR_NO_PACK: 422,
  TUTOR_NO_QUESTION: 422,
  TUTOR_UNGROUNDED_ANSWER: 422,
  SAFE_HIT: 422,
  SAFE_FORBIDDEN: 403,
  DH_UPSTREAM_UNCONFIGURED: 503,
  DH_TEMPLATE_MISSING: 503,
  DH_LIVE_CREATE_FAIL: 502,
  DIAG_REQUIRED: 409,
  DIAG_NO_PACK: 422,
  DIAG_INSUFFICIENT_ITEMS: 422,
  DIAG_IN_PROGRESS: 409,
  DIAG_SKIP_FORBIDDEN: 400,
  DIAG_NOT_STUDENT: 403,
  DIAG_UNGROUNDED: 422,
  DIAG_ALREADY_DONE: 409,
  GRAPH_NOT_FOUND: 404,
  GRAPH_CYCLE: 500,
  GRAPH_KP_NO_SCRIPT: 422,
  GRAPH_KP_NO_ITEM: 422,
  CURR_BELOW_FLOOR: 422,
  CURR_LLM_FILL_FORBIDDEN: 422,
  MAST_NO_EVIDENCE: 422,
  MAST_UNKNOWN_KP: 404,
  PATH_NO_DIAG: 409,
  PATH_ITEM_REQUIRED: 422,
  PATH_KP_MISMATCH: 409,
  PATH_MARKDOWN_FORBIDDEN: 422,
  PATH_IN_LESSON_LOCKED: 409,
  QB2_LLM_VARIANT_FORBIDDEN: 422,
  QB2_WRONG_KP: 422,
  QB2_NO_ITEM: 422,
  TALK_PATH_CHANGE_FORBIDDEN: 409,
  TALK_CLASSIFY_LOW_CONF: 422,
  TALK_UNGROUNDED_PREREQ: 422,
  ROOM_UNAVAILABLE: 503,
  ROOM_FAKE_FORBIDDEN: 409,
  ROOM_PARENT_FORBIDDEN: 403,
  BOARD_NO_SCRIPT: 422,
  BOARD_OVERLAY_FORBIDDEN: 409,
  BOARD_STEP_MISMATCH: 409,
  EVID_INSUFFICIENT: 422,
  EVID_GUESS_FORBIDDEN: 422,
  EVID_ASR_ALONE: 422,
  EVID_PATH_LOCKED: 409,
}

export class EduError extends Error {
  code: EduCode
  status: number
  extra?: Record<string, unknown>
  constructor(code: EduCode, message?: string, status?: number, extra?: Record<string, unknown>) {
    super(message || EDU_CODES[code])
    this.code = code
    this.status = status ?? STATUS[code] ?? 400
    this.extra = extra
  }
}

export function sendEduError(res: Response, err: EduError | EduCode) {
  const e = err instanceof EduError ? err : new EduError(err)
  res.status(e.status).json({
    error: { code: e.code, message: e.message, ...(e.extra || {}) },
  })
}

export function sendEduOk(res: Response, data: unknown, status = 200) {
  if (data instanceof Promise) {
    throw new Error('sendEduOk 收到未 await 的 Promise，会序列化成 {}')
  }
  res.status(status).json(data)
}

export function asyncRoute(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response) => {
    fn(req, res).catch(err => {
      if (err instanceof EduError) {
        sendEduError(res, err)
        return
      }
      console.error('[edu]', err instanceof Error ? err.message : err)
      sendEduError(res, new EduError('ORCH_TOOL_FAIL', '服务暂时不可用', 500))
    })
  }
}
