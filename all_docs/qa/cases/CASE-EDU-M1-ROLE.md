# CASE-EDU-M1-ROLE

> 关联：REQ-E020–E025 · CAP-ROLE-01–06 · 计划 T-QA-M1  
> 手段：L1 契约 `npm run test:edu-m1`（code/）

## 步骤

1. 未登录 GET `/api/edu/reports` → 401 `AUTHZ_UNAUTHENTICATED`
2. 注册 `agree:false` → 422 `ROLE_AGREE_REQUIRED`
3. 注册家长成功 → 会话 cookie
4. 错密码 / 错角色 → 401 `ROLE_BAD_CREDENTIALS`
5. 创建学生 → 再创建第二孩 409 `ROLE_SECOND_CHILD`
6. 学生登录后 GET `/api/edu/reports` → 403 `AUTHZ_DENIED`
7. 无 ACCESS_TOKEN 不能打 `/api/live/sessions`（运维口令仍在）

## 通过判据

`npm run test:edu-m1` 全绿。UI 登录/注册/绑定对齐 mocks（T3/T4）。

## 本轮

- 执行：**PASS** `npm run test:edu-m1` 13/13（2026-11-27）
- 视觉：`all_docs/qa/evidence/edu/m1-login.png` / `m1-register.png` / `m1-bind.png` / `m1-import-reject.png`
