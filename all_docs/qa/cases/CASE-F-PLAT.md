# CASE-F-PLAT

> 关联：F-001–F-010 · CHG `all_docs/changes/2026-11-27-F表平台引导鉴权验收.md`  
> 手段：`npm run test:f-plat`

## 专题/需求对标

| CAP 验收摘录 | 本 CASE 期望 | 证据 |
|--------------|--------------|------|
| F-001 HTTP 默认 8787；GET /api/health | health 200；.env.example PORT=8787 | f-plat |
| F-002 生产托管 SPA，刷新不 404 | GET 未知路径回 index.html | f-plat |
| F-003 Vite :5180 代理 | README + vite.config | 静态 |
| F-004 .env 不覆盖已有环境变量 | `if (!(key in process.env))` | 静态 |
| F-005 DATA_DIR：SQLite + uploads | config 指向 data/uploads | 静态+运行 |
| F-006 Docker 8787 + 挂载 data | compose 文件（本轮未实跑容器） | 静态 |
| F-007 npm run smoke | package.json smoke | 另跑 59/59 |
| F-008 start 检查 Node≥20、复用 node_modules、非 venv | start.bat / start.sh | 静态 |
| F-009 stop 停本项目 8787 | stop.bat | 静态 |
| F-010 README 含无 CUDA / 启停 / 上游 | code/README.md | 静态 |

## 本轮

- 执行：**PASS** `npm run test:f-plat` 27/27（含本组）；`npm run smoke` 59/59
