# CASE-EDU-M3-ORCH-DH-TUTOR

> 关联：REQ-E001–E005 / E010–E016 / E030–E038 / E050 · CAP-ORCH / TUTOR / DH / CONTENT-03 / SAFE-01  
> 手段：L1 `npm run test:edu-m3`（code/）+ 学生首页/上课皮肤截图

## 步骤

1. 家长不能 `POST /api/edu/lessons` → 403 `AUTHZ_DENIED`
2. 无包科目（化学）开课 → 422 `TUTOR_NO_PACK`
3. 学生开课 → `phase=teaching`，讲稿来知识点 script
4. 再开一节 → 409 `ORCH_CONCURRENT_LESSON` 带回 `lessonId`
5. `start_practice` → `phase=practice`，题目 JSON **无** `answer`
6. `standardAnswer` 与题库不一致 → 422 `ORCH_ANSWER_UNGROUNDED`
7. 答错 → 支架、不揭示；答对 → 肯定+变式
8. 跑题拉回 `offTopic`；危险话语 `SAFE_HIT` 审计 digest 无原文
9. 30s 内 `end` → `completion=unfinished`，无掌握结论
10. `POST /lessons/:id/live` 且 `VIDU_API_KEY` 空 → 503 `DH_UPSTREAM_UNCONFIGURED`，课 `phase=failed`
11. ClassPage 静态：无 Agent 轨、无 knowledgeUri、无 `/signal` HTTP 轮询

## 通过判据

- `npm run test:edu-m3` 全绿
- 学生首页有包/空态对齐 `student-home.html` / `student-home-empty.html`
- 上课四态对齐 class / drill / fail / safe；无 ready 不得「正在直播」
- 无 Key 时 CAP-DH **媒体**允许 Blocked，不得用假片顶 PASS

## 本轮

- 执行：**PASS** `npm run test:edu-m3` 21/21（2026-11-27）
- 视觉：`all_docs/qa/evidence/edu/m3-stu-home.png` `m3-stu-home-empty.png` `m3-class.png` `m3-class-drill.png` `m3-class-fail.png` `m3-class-safe.png`
- DH 真 RTC：失败码仍本 CASE；媒体见 `CASE-EDU-DH-LIVE`（2026-11-27 live-media 远端 768px）
