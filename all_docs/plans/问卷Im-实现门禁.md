# 问卷 Im · 实现门禁答卷

> 日期：2026-11-27 | 用户原话：**A**（按所列 ★ 确认）  
> 执行：E1 从 T0 连做

| 题 | 确认值 |
|----|--------|
| Im0 | A 不擅自加深/偷浅 |
| Im1 | A 严格 T0→T18 |
| Im2 | A 已批 mocks 唯一视觉源 |
| Im3 | B `web/src/api/edu.ts` → `/api/edu/*` |
| Im4 | A 日常仅用户要求才 commit |
| Im5 | A systematic-debugging |
| Im-Async | 适用；advance 短同步；Live 异步；禁忙等/轮询信令 |
| Im-Concur | 适用；一学生一课；不另开线程 |
| Im-DB-Perf | 适用；LIMIT/WAL/短事务 |
| Im-DB-Sec | 适用；参数化；密码哈希；禁 Key 落库 |
| Im-Comm | 适用；REST+已有 WS/RTC |
| Im-API | 适用；`/api/edu/*` + 错误码 |
| Im-UI | 适用；列表上限；禁 zoom；学生无 Key 表单 |

## Wave3 锁定（2026-11-27）

用户原话「确认计划，执行=E1」。沿用上表纪律（Im0/2–5、Im-Async…Im-UI）。  
**Im1 本波：** 严格按 `2026-11-27-Wave3远程讲台-plan.md` 的 T0→T13（含 T-SPIKE），不复用 W1 的 T0–T18 序号。
