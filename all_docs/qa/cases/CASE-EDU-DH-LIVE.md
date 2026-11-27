# CASE-EDU-DH-LIVE

> 关联：REQ-E010–E016 · CAP-DH-01–07 媒体列 · CHG `all_docs/changes/2026-11-27-教育智能体真Live媒体.md`  
> 手段：本机已配上游 Key 时跑 `node tests/ui_sim/live-media.mjs`（code/）；Edge + 本地假摄像头；远端必须是 Vidu/AliRTC。

## 步骤

1. 学生 `dh_kid` 开数学课 → `POST /api/edu/lessons/:id/live` 200 且 `live.status=waiting`、含 RTC 字段
2. `POST .../signal-ticket` 200 且 body 含 `wsPath`（禁止序列化成 `{}`）
3. 打开 `/s/class/:id`，等到远端 `video.stage-video` `videoWidth>8`，HUD 为 LIVE，舞台是教师形象不是循环片/NO STREAM
4. INT 可点；字幕区可出现教师转写（假麦不要求学生句）
5. 家长在孩子 `in_progress` 时 `POST /api/edu/consult` → 409 `ORCH_PARENT_CHILD_BUSY`
6. 学生下课后再开咨询 → 200，`consultId` 与 `lessonId` 不同；`/p/ask/:id` 远端同样 `videoWidth>8`，HUD 为 CONSULT

## 通过判据

- 脚本 exit 0；学生/家长远端 `videoWidth=768`（或非 0 实帧）
- 证据 PNG：`all_docs/qa/evidence/edu/dh-stu-live.png` `dh-stu-interrupt.png` `dh-par-consult.png` 可见教师直播画面
- 失败码路径仍由 CASE-EDU-M3 / M4 覆盖（无 Key 503）
- **不得**用 LIVE 徽章或 `live.create` 200 顶替远端画面

## 本轮

- 执行：**PASS** `node tests/ui_sim/live-media.mjs`（2026-11-27）ATTACH waiting + TICKET wsPath + STUDENT/PARENT `videoW=768`；忙线 409
- 契约：`npm run test:edu-contract` **24/24**（含 ticket/heartbeat 必须 await）
- 视觉：上述三张 PNG
