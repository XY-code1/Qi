# 问卷 Pl · Wave3 计划门禁（已答）

> 日期：2026-11-27 | 用户原话：`A`（按所列 ★ 默认确认）  
> 对照：进入计划阶段整卡 · 设计已批准 `2026-11-27-Wave3远程讲台-设计.md`

| 题 | 确认值 |
|----|--------|
| Pl0 | **B** 按文件/REQ 可勾选 |
| Pl-Exec | **E1** 确认计划后连做；失败停。≠ S3-Auto |
| Pl1 | **A** 全部已批 Wave3 P0（REQ-E090–E100；CAP-TALK/ROOM/BOARD/EVID） |
| Pl2 | **A** 视觉已批，皮肤同交；对齐 `class-w3*.html` |
| Pl-Visual.0–.6 | **A** 同交；UI Task 含 mock 四行；双门槛 GO；禁骨架末轮返工 |
| Pl3 | **A** 2–5 分钟一步 |
| Pl4 / Pl-Test.7 | **A** 不写单元测试文件 |
| Pl-Test.0 | 沿用设计 **S3-Auto** |
| Pl-Test.1 / WHAT | 全集全开（见 plan 测试专节）；不可静默裁 |
| Pl-Test.1i W2v | **W2v.1–5 全开**；M6v 机读截图 |
| Pl-Test.2 | M2 契约 + M3 引擎/DB + M4 ui-sim + M5 run_all + **M6v** |
| Pl-Test.3 | **S3-Auto** |
| Pl-Test.4 | **C** 功能点跟测 + 里程碑出口 + 阶段末回归 |
| Pl-Test.9 | **A** P0 失败阻断下一里程碑 |
| Pl-Test.9v | **A** 视觉 FAIL 阻断；禁软 PASS |
| Pl-Test.12 | U1+U2+U3+U4 |
| Pl-Test.13 | **A** 总验证=回归（切片须已测） |
| Pl-Async | 分类可异步；写库 **EvidenceGate 短事务**；禁 HTTP 轮询冒充教室 tick |
| Pl-Concur | 一学生一课；SQLite 单写 |
| Pl-DB-Perf | WAL/短事务/参数化；migration **008** |
| Pl-DB-Sec | 参数化；禁拼接；无「我学会了」写库入口 |
| Pl-Comm | REST 管板书/分类；RTC 只管音频/转写 |
| Pl-API | `/api/edu/*` + `TALK_`/`ROOM_`/`BOARD_`/`EVID_` |
| Pl-UI | 对齐教室 mock；禁用项可见不隐藏；铺满 ≥1280 |
| Pl5 | M1 表+闸 → M2 接话 → M3 板书+教室场景（含 **S-ROOM-01**）→ M4 教室 UI 同交 → M5 测试 |
| Pl6 | 笔画粉笔、VR、家长 3D、多人格上场 **不做** |

**Pl-Depth：** R-Depth=B；本波粒度 Pl0=B 文件级。**不降**已批 P0 覆盖。
