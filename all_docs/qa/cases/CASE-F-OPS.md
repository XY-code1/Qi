# CASE-F-OPS

> 关联：F-105–F-111 · CHG `all_docs/changes/2026-11-27-F表平台引导鉴权验收.md`

## 专题/需求对标

| CAP 验收摘录 | 本 CASE 期望 | 证据 |
|--------------|--------------|------|
| F-105 120s 无心跳非终态 → 上游 sync | cleanup 扫描间隔与心跳窗口存在 | `cleanup.ts` 静态 |
| F-106 15min 仍非终态 → stale_cleanup | STALE_AFTER_MS | 静态 |
| F-107 签发 ticket 时删过期 | ticket-store issue() DELETE expires | 静态 |
| F-108 ValidationError 400 信封 | POST 空人设 `{success:false,message}` | f-plat |
| F-109 关闭 X-Powered-By | health 无该头 | f-plat |
| F-110 启动横幅不打印密钥明文 | 横幅「已配置」，无 fake key | f-plat |
| F-111 无 CUDA；核心链路不许造假 | README/start 声明；无假片 | 静态+既有 DH 媒体 |

## 本轮

- 执行：**PASS** f-plat（108–110）；105–107/111 静态+脚本
