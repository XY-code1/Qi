# CASE-EDU-M5-CONTRACT

> 关联：REQ-E023 / E053 / E005 / E052 · CAP-SAFE-03/04 · CAP-ORCH-06/07  
> 手段：L1 `npm run test:edu-contract`（code/）

## 步骤

1. 改课次/事件/报告/咨询 id 看别人的 → 403/404
2. 家长 POST advance / PUT phase → 拒绝
3. 同一学生双开课 409；并发仅一节 in_progress
4. 搜索 q 注入不 500；静态扫 edu 无 `+` 拼 SQL
5. 报告/事件列表有 LIMIT；`limit=99999` 仍 ≤50
6. JSON >4mb → 413
7. 教育页无 `setInterval` 打 `/signal`
8. `/uploads/{uuid}.ext` 不含学生登录名

## 通过判据

`npm run test:edu-contract` 全绿。

## 本轮

- 执行：**PASS** `npm run test:edu-contract` 24/24（2026-11-27，含 ticket await 静态）
- 视觉：本 Task 无新 UI
