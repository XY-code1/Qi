# CASE-F-BOOT-AUTH

> 关联：F-011–F-020 · CHG `all_docs/changes/2026-11-27-F表平台引导鉴权验收.md`  
> 手段：`npm run test:f-plat` + `node tests/ui_sim/f-table-ui.mjs`

## 专题/需求对标

| CAP 验收摘录 | 本 CASE 期望 | 证据 |
|--------------|--------------|------|
| F-011 health 公开 | 无口令 200 | f-plat |
| F-012 bootstrap 字段集 | authRequired/provider/providerConfigured/cloneEnabled/chatEnabled | f-plat |
| F-013 未配 Key 通话页引导填 VIDU_API_KEY | 红字引导，非静默 | `f-unconfigured.png` |
| F-014 克隆未启用提示；官方音色仍可用 | cloneEnabled=false；Tina 等 6 个官方 | f-plat；`f-voices.png` |
| F-015 未配 OPENAI_* 隐藏聊天 | chatEnabled=false；联系人页无聊天按钮 | bootstrap；`f-contacts.png` |
| F-016 ACCESS_TOKEN 空则 API 匿名 | 空口令 /api/live/voices 200 | f-plat |
| F-017 非空则 Bearer 401 | 无/错 token 401 | f-plat |
| F-018 人员必须先登录才能进工作台；错凭据不得进入 | 统一 `/login`；错密码仍停在登录页并出错误文案。ACCESS_TOKEN 仍只给机器 API（F-016/017） | `f-gate.png` `f-gate-bad.png` |
| F-019 信令 WS 用一次性 ticket | smoke 二次 ticket close 1003 | smoke |
| F-020 /uploads 公开 | GET 无口令 200 | f-plat |

## 本轮

- 执行：**PASS** f-plat 27/27；f-table-ui PASS
