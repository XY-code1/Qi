# CASE-OPS-SETUP

| 字段 | 值 |
|------|-----|
| CASE-ID | CASE-OPS-SETUP |
| **关联变更 CHG** | `all_docs/changes/2026-11-27-运维配置台直达.md` · `all_docs/changes/2026-11-27-配置台独立页Tab.md` · `all_docs/changes/2026-11-27-配置页铺满主区.md` |
| **测哪个功能/行为** | 点「配置」进入独立 `/setup` 页；5 个 tab 分类配置；直达 URL；保存热更新且不回显密钥 |
| **CAP-ID** | 无（运维 UX；不得顶 F 表 GO） |
| 类型 | 功能 |
| 优先级 | P1 |
| 状态 | Passed |

## 专题/需求对标

| 验收摘录 | 本 CASE 期望 | 证据 |
|----------|--------------|------|
| 横幅五项可在前端配置 | 独立页 5 tab：上游密钥 / 访问口令 / 音色克隆 / 文字聊天 / 长期记忆 | `f-setup.png` `f-setup-public.png` |
| 提供直达地址 | `/setup?tab=vidu\|token\|public\|openai\|memory`；旧 `/?panel=setup` 重定向 | f-plat；横幅含 `/setup` |
| 密钥不回显 | GET bootstrap / POST /api/ops/setup / 横幅均不含提交的密钥明文 | f-plat |
| 不改项目 .env | 写入测试 DATA_DIR/ops.env | f-plat |
| 热更新 | POST PUBLIC_BASE_URL 后 cloneEnabled=true，无需重启 | f-plat |

## 怎么测 — 前置条件

- 独立端口 `test:f-plat`（9417），不碰 :8787
- 视觉：Vite :5180 或生产已重建 dist

## 怎么测 — 步骤（主路径）

1. `npm run test:f-plat`（仓库 `code/`）
2. 点侧栏「配置」或打开 `http://localhost:5180/setup`
3. 确认 5 个 tab 切换；每 tab 有本页直达 + 该类表单

## 期望

- bootstrap.setup 长度 5，每项 href 含 `/setup?tab=`
- POST 带新密钥时响应与后续 bootstrap 均无该明文
- 配置为独立整页 + 横向 tab，不再占用通话右侧抽屉

## 负面 / 边界

1. 已开启 ACCESS_TOKEN 时匿名 POST `/api/ops/setup` → 401
2. 密钥字段留空提交 → 不覆盖原值

## 版式不变量

- 对照：运维 HUD + rail + `.card` / `.chip` / `.field` / `.btn.primary` / 青紫 token
- 主区铺满侧栏右侧；tab 五等分拉满；卡片内说明|字段左右分栏，不贴左窄条
- 运维轨含「权限」进 `/admin`、「配置」进 `/setup`；学生页不加运维轨
- 证据：`all_docs/qa/evidence/ftable/f-setup.png` `f-setup-public.png`

## 本轮

- 执行：**PASS** `npm run test:f-plat` 33/33；`node tests/ui_sim/f-table-ui.mjs`；视觉 `f-setup.png` `f-setup-public.png`
- 未宣称 F 表 / Wave3 产品 GO
