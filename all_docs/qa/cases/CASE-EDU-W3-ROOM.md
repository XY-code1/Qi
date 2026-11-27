# CASE-EDU-W3-ROOM

> 关联：REQ-E093–E094 / E099–E100 · CAP-ROOM-01–06  
> 手段：L1 `test:edu-w3` + S-ROOM-01 + 夹具 class/lookback/fail

## 步骤

1. 学生课 `CLS-ROOM` 进画：教室（窗/黑板/地板/讲台/课桌）里，讲台上是真人数字人（Live 表情/口型/动作），不是几何机器人，也不是整屏一张静图
2. pose 指板 / 回头 `?visual=lookback`
3. `sim=fail` → `ROOM_UNAVAILABLE`，无绿点 LIVE、无循环片
4. 家长 GET classroom → 403 `ROOM_PARENT_FORBIDDEN`；咨询页无 `CLS-ROOM`
5. Live 失败与教室失败分码：无 Key 时课仍 teaching、教室 ready

## 通过判据

- `S-ROOM-01-结论.md` **GO**
- `w3-class.png` `w3-lookback.png` `w3-fail.png` `w3-spike.png`
- 家长页无黑板主舞台

## 本轮

- 行为：`test:edu-w3` ready/pose/fail/家长403；`test:edu-m3` 分码
- 视觉：上列 PNG；**不得**宣称 CAP-ROOM 产品 GO 直至 `verify:uisim` 与对账双列齐
