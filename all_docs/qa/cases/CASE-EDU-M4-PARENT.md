# CASE-EDU-M4-PARENT

> 关联：REQ-E005 / E012 / E040–E045 / E051 · CAP-PAR-01–06 · CAP-ORCH-07 · CAP-DH-02  
> 手段：L1 `npm run test:edu-m4`（code/）+ 家长台截图

## 步骤

1. 家长 `GET /reports` 空列表 `{items:[],next:null}`
2. 学生上课中 `POST /consult` → 409 `ORCH_PARENT_CHILD_BUSY`
3. 结课（含 30s 内未完成）自动插入报告，无需「生成」
4. 正确数 ≤ 尝试；无题/未完成不得「掌握优秀」
5. 详情含学生/年级/学科/时长/练习/薄弱点/总结/保护
6. 学生读详情 403；其他家长 404
7. 无 PUT 改分
8. 搜索 `q` 参数化；注入串不报 500
9. 无 Key `POST /consult` → 503，`consultId` ≠ 学生 `lessonId`

## 通过判据

- `npm run test:edu-m4` 全绿
- 列表/空态/详情/问老师/忙碌对齐 mock
- 咨询 Live 与学生课隔离；媒体见 `CASE-EDU-DH-LIVE`

## 本轮

- 执行：**PASS** `npm run test:edu-m4` 17/17（2026-11-27）
- 视觉：`m4-par-home.png` `m4-par-empty.png` `m4-par-report.png` `m4-par-ask.png` `m4-par-busy.png`；真咨询画面 `dh-par-consult.png`
