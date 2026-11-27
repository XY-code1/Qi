# Aether Link · 实时数字人对话

企业级 1:1 功能复刻（Vidu S1 Live + 阿里云 ARTC），全新舞台中心 HUD。

- **控制面**：本仓库 Node.js（Express + `ws` + SQLite）
- **数字人 / ASR / TTS / 口型**：全部在 Vidu 云端，本机 **不需要 Python / CUDA / 本地权重**
- **媒体**：浏览器 AliRTC Web SDK 直连阿里云 ARTC，音视频不经过本 Node 进程

## 一键启动

Windows：双击 `start.bat`（仓库根或本目录均可）。

脚本会检查 **Node.js 20+**，安装依赖（已有则跳过），构建前端（已有 `web/dist` 则跳过），然后打开：

http://localhost:8787

全站只走统一登录 http://localhost:8787/login（运维默认 `ops` / `ops123456`，请登录后在「权限」里另建账号）。家长注册、学生由家长创建。侧栏「权限」管理账号。

停止：`stop.bat`

开发双进程：`npm run dev:server`（:8787）+ `npm run dev:web`（:5180，代理 API）。

## 配置

运维台可直接填写（写入 `DATA_DIR/ops.env`，立即生效，不必改 `.env` 后重启）。密钥只写不读：

- 配置台 http://localhost:8787/setup
- 上游密钥 http://localhost:8787/setup?tab=vidu
- 访问口令 http://localhost:8787/setup?tab=token
- 音色克隆（PUBLIC_BASE_URL） http://localhost:8787/setup?tab=public
- 文字聊天 http://localhost:8787/setup?tab=openai
- 长期记忆摘要 http://localhost:8787/setup?tab=memory

也可复制 `.env.example` 为 `.env`：

| 变量 | 必填 | 不填时 |
|------|------|--------|
| `VIDU_API_KEY` | 真实通话必填 | 服务能起、smoke 能过；发起通话会明确失败 |
| `PUBLIC_BASE_URL` | 音色克隆需要公网可达地址 | 克隆入口提示未启用；官方音色仍可用 |
| `OPENAI_BASE_URL` + `API_KEY` + `MODEL` | 联系人文字聊天；记忆摘要（Step 2） | 隐藏「聊天」；摘要 pending |
| `MEMORY_ENABLED` / `MEMORY_AUTO_INJECT` | 长期记忆总开关 / 接通时自动写入人设 | 默认开；关总开关=无痕，不落库不注入 |
| `ACCESS_TOKEN` | 可选 | 空 = 内网开放 |

## 冒烟

```
npm run smoke
```

使用本机假上游，不依赖真实 Key。不含 RTC 媒体面。

## 长期记忆

按联系人隔离；没有联系人时按音色（默认 Tina）一份 rolling 摘要。

### 怎么用（两通会话）

1. 配好 `VIDU_API_KEY`。要让第二通**自然用上**第一通的事实，还须 `OPENAI_BASE_URL` / `OPENAI_API_KEY` / `OPENAI_MODEL`（摘要融合）。只配 Vidu、不配 OpenAI：对话会落库，摘要任务 `pending`，下一通没有可注入的记忆。
2. 第一通：选形象/音色（或联系人）后「建立链路」，正常说话。挂断后后台融合 rolling，不挡聊天。
3. 第二通：用**同一联系人或同一音色**再开。创建 Live 前会把 rolling 包进 `avatar.persona`（Vidu 人设一次性）。指挥岛 **MEM**：无记忆会 toast「暂无历史记忆」；本通已注入则下一通强制刷新。不要指望通话中热更新人设。
4. 管理：左侧「历史」→ 设置（无痕 / 自动注入 / 阈值 4–200）、记忆卡片（编辑 / 删除 / 重生）、点开会话看消息并「立即生成摘要」。

数据在 `DATA_DIR` 的 SQLite。重启服务后会话消息、rolling、开关都还在。关掉「记忆功能总开关」= 无痕：不落库、不摘要、不注入。

冒烟（假上游）覆盖：第二通人设含第一通关键信息、进程重启后记录仍在。真人开口提及需真实 Key 与真通话，不在 `npm run smoke` 里。

## Docker

```
docker compose up --build
```

端口 8787，数据卷 `./data`。
