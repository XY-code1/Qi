# CASE-UNIFIED-AUTH

| 字段 | 值 |
|------|-----|
| CASE-ID | CASE-UNIFIED-AUTH |
| **关联变更 CHG** | `all_docs/changes/2026-11-27-统一登录权限.md` |
| **测哪个功能/行为** | 全站只走 `/login`；账号自带 ops/parent/student；按角色进工作台；运维可管账号 |
| **CAP-ID** | F-016 / F-017 / F-018（人员门）/ CAP-ROLE-01 |
| 类型 | 功能 |
| 优先级 | P0 |
| 状态 | Passed |

## 专题/需求对标

| 验收摘录 | 本 CASE 期望 | 证据 |
|----------|--------------|------|
| 不要多个登录入口 | 未登录访问 `/` `/setup` `/s/*` `/p/*` 均落到 `/login`；无 ACCESS LOCK 第二门 | `f-gate.png` |
| 一套账号管理 | 登录不选手动角色；`ops` 进通话台，家长进报告/绑定，学生进 `/s/home` | `f-call.png` `f-admin.png` `m1-login.png` |
| 权限管理 | `/admin` 列出账号；仅运维可新建运维号；学生/家长 403 | `f-admin.png`；`test:edu-m1` |
| F-016 空 ACCESS_TOKEN API 匿名 | 未改冻结：空口令时 `/api/live/*` 仍可匿名 | `test:f-plat` |
| F-018 错凭据不得进 | 错密码停在 `/login` 并出错误文案 | `f-gate-bad.png` |
| 学生页无运维轨 | 学生壳仍是 EduShell，无 72px rail | 学生页截图 |

## 怎么测 — 前置条件

- 服务已迁移 users 含 `ops`，并种子 `ops` / `ops123456`
- `test:edu-m1` 独立端口；视觉用 :8787 或 Vite :5180

## 怎么测 — 步骤（主路径）

1. `npm run test:edu-m1`
2. 打开 `/login`，用 `ops` / `ops123456` 登录 → `/`
3. 侧栏「权限」→ `/admin` 见账号表
4. 退出后再用家长/学生账号登录，分别进报告台/课堂

## 期望

- 登录页无「我是家长/我是学生」
- 运维会话在 ACCESS_TOKEN 非空时仍可调 `/api/live/sessions`
- 学生调 `/api/edu/admin/users` → 403

## 负面 / 边界

1. 家长凭据 + `role=student` 仍 401（API 可选角色过滤保留）
2. 未登录 POST `/api/edu/auth/logout` 仍 200 清 cookie

## 版式不变量

- 对照：`all_docs/design/edu-agent/mocks/login.html` · `all_docs/design/realtime-dh/mocks/admin.html`
- 登录：HUD AETHER LINK / SYSTEM LOGIN + 居中 glass panel + 主按钮登录 + 家长注册链
- 权限：HUD + 72px 运维轨 + 主区表/新建卡双栏
- 证据：`all_docs/qa/evidence/ftable/f-gate.png` `f-gate-bad.png` `f-admin.png` `f-edu-entry.png`

## 本轮

- 执行：**PASS** `test:edu-m1` 23/23；`WEB_ORIGIN=http://localhost:8787 node tests/ui_sim/f-table-ui.mjs`；侧栏点教育进 `/s/home`
- 视觉：`f-gate.png` `f-gate-bad.png` `f-admin.png` `f-call.png` 对齐 mock
- 未宣称 F 表 / Wave3 产品 GO
