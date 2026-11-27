# CASE-EDU-W3-BOARD

> 关联：REQ-E095 / E098 · CAP-BOARD-01–06  
> 手段：L1 `test:edu-w3` + 夹具 empty/drill

## 步骤

1. GET board 逐步 `body` 与种子一致；口播绑 `currentStepId`
2. overlay 查询 → `BOARD_OVERLAY_FORBIDDEN`
3. 无脚本 → 200 空板 `BOARD_NO_SCRIPT`，文案不假装已写
4. 练习叠教室，题干 `questionId` 来题库，不切半身

## 通过判据

- `w3-empty.png` 空板口讲；`w3-drill.png` 教室仍在且选项可点
- 禁止板上字当题干权威

## 本轮

- 行为：`test:edu-w3` body/空板/overlay/口播绑步
- 视觉：`w3-empty.png` `w3-drill.png`
