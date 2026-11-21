# 本项目端口

权威表：`%USERPROFILE%\.cursor\ports\registry.yaml` → `realtime-digital-human`  
策略：与源项目 `digital-human-live` 默认口 **1:1**（非 3100/8100 号段）。

| 角色 | 端口 | 何时 |
|------|------|------|
| HTTP + 信令 WS + SPA | 8787 | 生产 / `start.bat` |
| Vite 开发 | 5180 | 仅 `npm run dev`，代理到 8787 |

覆盖：环境变量 `PORT`。冲突时改 PORT 并同步打开的浏览器 URL。
