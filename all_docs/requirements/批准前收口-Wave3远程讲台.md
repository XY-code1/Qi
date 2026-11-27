# 批准前收口（Wave3 远程讲台）

> 日期：2026-11-27 | 触发：TR0 ★包均已 B2（用户 `全部按默认`）  
> 状态：**收口完成**；需求已于 2026-11-27 用户原话「批准需求」批准

## 1. 覆盖率重算

- 对标分母 Denom：**96**（Wave2 已批 87 + C-E180/181/182/183/184/185/187/188/193）  
- 不扩分母：C-E186/194 政策；C-E189 拆自 C-E018；C-E190 可后且 A3 不含手写 OCR；C-E191 无对标；C-E192 范围外  
- Covered：**96**  
- Coverage：**100%**（门槛 90%）  
- 结论：通过。本轮专题只加脚注，未再增对标行。

## 2. 依赖 / 合成 / Spike 总表

```text
ROLE 学生登录
  →（Wave2）DIAG → MASTERY → PATH
  → createLesson(pathItemId)
      → ROOM 教室 ready（S-ROOM-01 GO 后 PRODUCT）
          → BOARD 逐步板书
          → DH 真通道音频/转写（禁假）
          → TALK 分类接话 → 短答 / 拉回 / SAFE
          → TUTOR 练习（题库）
          → EVIDENCE 闸
              → 作答才 MASTERY.applyGrade
              → 口令才切阶段
              → 课中 pathItem 锁定
          → 结课 PATH rebuild
      → PARENT 报告 + 路径进度
  家长咨询 → 半身 Live（不进 ROOM）
```

| 专题 | 依赖 | Spike | NO-GO |
|------|------|-------|-------|
| TR-TALK | DH 打断/ASR；GRAPH 前置讲稿 | 无 | 分类改掌握；多人格上场；一句问换课 |
| TR-CLASSROOM | PATH 开课；禁假 DH | **S-ROOM-01** | overlay/假视频当教室；`ROOM_UNAVAILABLE` 不得出门 |
| TR-BOARD | CURR 脚本；ROOM 空间 | 无 | 生成手当权威；无脚本装已写 |
| TR-EVIDENCE | TALK 事件；TUTOR 作答；MAST/PATH | 无 | 猜测/ASR 单独写库；课中改 pathItem |

W1/W2 专题不重开、不裁 CAP。

### 错误码族（Wave3）

`TALK_PATH_CHANGE_FORBIDDEN` `TALK_CLASSIFY_LOW_CONF` `TALK_UNGROUNDED_PREREQ`  
`ROOM_UNAVAILABLE` `ROOM_FAKE_FORBIDDEN` `ROOM_PARENT_FORBIDDEN`  
`BOARD_NO_SCRIPT` `BOARD_OVERLAY_FORBIDDEN` `BOARD_STEP_MISMATCH`  
`EVID_INSUFFICIENT` `EVID_GUESS_FORBIDDEN` `EVID_ASR_ALONE` `EVID_PATH_LOCKED`

## 3. Wave3 P0 冻结声明（已写入 CAP 冻结表）

**进 Wave3（阻塞批准，B2 已同意）：**  
CAP-TALK-01–09，CAP-ROOM-01–06，CAP-BOARD-01–06，CAP-EVID-01–06，REQ-E090–E100。

**不进 Wave3（有名可后/不做）：**  
笔画粉笔；走下讲台；VR 班级；多人格上场；家长 3D 教室；课中换 pathItem；学生点芯片跳阶段。

**W1/W2 已批 CAP 不裁减。** F 表不废止。学生课舞台语义升级，不废止真通道/题库/路径。

### B2.5 零人工意向汇总（供设计 D-Test）

| 专题 | B2.5 |
|------|------|
| TR-TALK | 是 |
| TR-CLASSROOM | 是 |
| TR-BOARD | 是 |
| TR-EVIDENCE | 是 |

建议设计 **S3-Auto**：SC 须 API/DB 证据；教室失败与禁 overlay 可断言；禁止只截「有个黑板图」。

## 4. 专题看板（B2 清零）

| 代号 | 状态 | 阻塞批准 |
|------|------|----------|
| TR-TALK | 已完成 | 是 |
| TR-CLASSROOM | 已完成 | 是 |
| TR-BOARD | 已完成 | 是 |
| TR-EVIDENCE | 已完成 | 是 |

无「待 B2」混入已完成。

## 5. 商业完整度（需求级）

C1–C12 见主需求 §12 草案，收口维持 **通过（需求级）**：J9 闭环；教室失败/无脚本/分类失败空错；禁假数据；不做清单诚实。实现后须 CASE。
