# CASE-F-UI

> 关联：F-112–F-119 · CHG `all_docs/changes/2026-11-27-F表平台引导鉴权验收.md`  
> 手段：`node tests/ui_sim/f-table-ui.mjs`（Vite :5180）

## 专题/需求对标

| CAP 验收摘录 | 本 CASE 期望 | 证据 |
|--------------|--------------|------|
| F-112 四入口：通话/音色/联系人/历史 | 侧栏四钮可达，不因教育路由隐藏 | `f-call.png` `f-voices.png` `f-contacts.png` `f-history.png` |
| F-113 舞台为核心，装饰不遮挡 | 空闲舞台可见占位文案，辉光在框 | `f-call.png` |
| F-114 状态可区分 | HUD STANDBY（idle） | `f-call.png` |
| F-115 实时字幕区 | 舞台「双方说话内容会像微信一样出现」 | `f-call.png` |
| F-116 波形不冒充 ASR | 空闲波形点，无假字幕 | `f-call.png` |
| F-117 空态/错误态含 Key 引导 | 未配 Key 红条 + 无 GPU 说明 | `f-unconfigured.png` |
| F-118 桌面分辨率 | 1440×900 四入口不丢功能 | 上述 PNG |
| F-119 人员入口科技感 | 统一登录页（AETHER LINK / SYSTEM LOGIN），不再使用 ACCESS LOCK 第二门 | `f-gate.png` |

## 本轮

- 执行：**PASS** f-table-ui；未在本 CASE 点开真实通话（舞台媒体见 CASE-EDU-DH-LIVE）
