# CASE-EDU-W3-TALK

> 关联：REQ-E090–E092 · CAP-TALK-01–09  
> 手段：L1 `npm run test:edu-w3` + 夹具 `/s/class/preview?visual=talk`

## 步骤

1. 课中六类分类写入 `utterance_events`，`changed_mastery=0` `changed_path=0`
2. 前置短答后 `pathItemId` 不变；黄条「短答前置、课没换」
3. 低置信请再说，不写掌握
4. 安全拦截 `CLS-SAFE` / `CLS-SAFE-W3`；无「我学会了」按钮
5. 插话后仍 `CLS-ROOM`，无第二张脸

## 通过判据

- `test:edu-w3` 分类/低置信/禁换课全绿
- 视觉 `w3-talk.png` 对齐 `class-w3-talk.html`
- 不得用行为绿顶视觉 PASS

## 本轮

- 行为：`test:edu-w3` 契约
- 视觉：`all_docs/qa/evidence/edu/w3-talk.png`
