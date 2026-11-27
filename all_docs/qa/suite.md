# 测试套件登记

| CASE-ID | 关联 CHG | CAP | 本轮结果 |
|---------|----------|-----|----------|
| CASE-MEM-S1-001 | `all_docs/changes/2026-11-21-长期记忆Step1落库.md` | F-120–F-123 / F-133 | **PASS** smoke 31/31（2026-11-21） |
| CASE-MEM-S2-001 | `all_docs/changes/2026-11-21-长期记忆Step2摘要.md` | F-124–F-128 | **PASS** smoke 35/35（2026-11-21） |
| CASE-MEM-S3-001 | `all_docs/changes/2026-11-21-长期记忆Step3注入.md` | F-129–F-131 | **PASS** smoke 41/41（2026-11-21） |
| CASE-MEM-S4-001 | `all_docs/changes/2026-11-21-长期记忆Step4管理界面.md` | F-126 / F-132 | **PASS** smoke 50/50（2026-11-21） |
| CASE-MEM-S5-001 | `all_docs/changes/2026-11-21-长期记忆Step5端到端.md` | F-129 / F-134 | **PASS** smoke 57/57；真人提及 Blocked 缺 OPENAI_* |
| CASE-CALL-HANGUP-001 | `all_docs/changes/2026-11-26-挂断后仍拦截新通话.md` | F-032 / F-044 / F-045 | **PASS** smoke 59/59（2026-11-26） |
| CASE-CALL-CAM-BUSY-001 | `all_docs/changes/2026-11-26-摄像头占用不中断视频.md` | F-038 / F-041 | 待手测（真实摄像头占用） |
| CASE-EDU-M1-ROLE | `all_docs/changes/2026-11-27-教育智能体M1账号绑定.md` | CAP-ROLE-01–06；CAP-CONTENT-02 | **PASS** `test:edu-m1`；视觉 login/register/bind + `m1-import-reject.png` |
| CASE-EDU-M3-ORCH-DH-TUTOR | `all_docs/changes/2026-11-27-教育智能体M3编排上课.md` | CAP-ORCH / TUTOR / CONTENT-03 / SAFE-01；DH 失败码 | **PASS** `test:edu-m3` 21/21；视觉 m3-stu-home / class 四态 PNG；媒体见 CASE-EDU-DH-LIVE |
| CASE-EDU-M4-PARENT | `all_docs/changes/2026-11-27-教育智能体M4家长报告.md` | CAP-PAR-01–06；ORCH-07；DH-02 失败码 | **PASS** `test:edu-m4` 17/17；视觉 m4-par-* PNG；咨询媒体见 CASE-EDU-DH-LIVE |
| CASE-EDU-M5-CONTRACT | `all_docs/changes/2026-11-27-教育智能体M5负向契约.md` | CAP-SAFE-03/04；ORCH-06/07 | **PASS** `test:edu-contract` 24/24；无新 UI |
| CASE-EDU-DH-LIVE | `all_docs/changes/2026-11-27-教育智能体真Live媒体.md` | CAP-DH-01–07 媒体 | **PASS** `node tests/ui_sim/live-media.mjs` 远端 videoW=768；`dh-stu-live.png` `dh-stu-interrupt.png` `dh-par-consult.png` |
| CASE-EDU-UISIM | `all_docs/changes/2026-11-27-教育智能体UISIM.md` | 教育 UI CAP 视觉列门禁（不顶 DH 媒体） | **PASS** `verify:uisim` 17/17；P0–P4 审核卡 GO |
| T18 回归 | `all_docs/changes/2026-11-27-教育智能体T18回归.md` | smoke + 冻结 ⊆ 对账 | smoke **59/59**；`verify:cap` OK；**`verify:cap:go` FAIL**（F-021–F-104 仍未开始）；未宣称产品 GO |
| CASE-F-PLAT | `all_docs/changes/2026-11-27-F表平台引导鉴权验收.md` | F-001–F-010 | **PASS** `test:f-plat` |
| CASE-F-BOOT-AUTH | 同上 | F-011–F-020 | **PASS** f-plat + f-table-ui |
| CASE-F-OPS | 同上 | F-105–F-111 | **PASS** f-plat + cleanup 静态 |
| CASE-F-UI | 同上 | F-112–F-119 | **PASS** `f-call/voices/contacts/history/gate/unconfigured.png` |
| CASE-OPS-SETUP | `all_docs/changes/2026-11-27-运维配置台直达.md` · `all_docs/changes/2026-11-27-配置台独立页Tab.md` | 运维配置独立页 Tab | **PASS** `test:f-plat` 33/33；`f-setup.png` `f-setup-public.png` |
| CASE-UNIFIED-AUTH | `all_docs/changes/2026-11-27-统一登录权限.md` | F-018 人员门；CAP-ROLE；F-016 未自裁 | **PASS** `test:edu-m1` 23/23；f-table-ui；侧栏教育进课堂 |
| CASE-EDU-W3-TALK | `all_docs/changes/2026-11-27-Wave3-T9T12皮肤.md` | CAP-TALK | **PASS** `test:edu-w3` + uisim talk；视觉 `w3-talk.png`；不得顶本期 GO |
| CASE-EDU-W3-ROOM | 同上 | CAP-ROOM | **PASS** S-ROOM-01 GO + uisim CLS-ROOM；`w3-class/lookback/fail`；不得顶本期 GO |
| CASE-EDU-W3-BOARD | 同上 | CAP-BOARD | **PASS** `w3-empty.png` `w3-drill.png`；不得顶本期 GO |
| CASE-EDU-W3-EVID | 同上 | CAP-EVID | **PASS** `test:edu-w3` 闸；视觉 N/A；不得顶本期 GO |
