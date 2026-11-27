# CASE-EDU-W3-EVID

> 关联：REQ-E097 · CAP-EVID-01–06  
> 手段：L1 `test:edu-w3`（无独立视觉）

## 步骤

1. 猜测 / 口头「我会了」→ `EVID_GUESS_FORBIDDEN`，掌握不变
2. ASR 单独 → `EVID_ASR_ALONE`
3. 课中改 path → `EVID_PATH_LOCKED`
4. `questionId` 作答仍可走闸迁掌握；白名单口令「开始做题」可进练习

## 通过判据

- `test:edu-w3` 闸用例全绿
- 视觉 N/A（闸无独立屏）

## 本轮

- 行为：`test:edu-w3` 猜测/ASR/会了/课中锁
- 视觉：N/A
