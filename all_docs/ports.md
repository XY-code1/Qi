# 本项目端口

权威表：`%USERPROFILE%\.cursor\ports\registry.yaml` → `realtime-digital-human`  
策略：与源项目 `digital-human-live` 默认口 **1:1**（非 3100/8100 号段）。

| 角色 | 端口 | 何时 |
|------|------|------|
| HTTP + 信令 WS + SPA | 8787 | 生产 / `start.bat` |
| Vite 开发 | 5180 | 仅 `npm run dev`，代理到 8787 |

| UISIM API（loopback） | 9414 | 仅 `npm run verify:uisim`，发行默认不听 |
| UISIM Vite（loopback） | 5181 | 仅 UISIM；`VITE_API_TARGET` 指向 9414 |

覆盖：环境变量 `PORT`。冲突时改 PORT 并同步打开的浏览器 URL。发行/`start` **不得**打开 5181 harness。
