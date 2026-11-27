# S-ROOM-01 教室渲染 spike 结论

> 日期：2026-11-27 · Task T-SPIKE · 非产品入口 `/dev/room-spike`（仅非 PROD）

## 结论：**GO**

引擎选型：**自建 CSS 3D 场景**（`perspective` + `rotateX` 教室墙/地板 + 全身老师 pose 变换），**不引入 Three.js**。与已批 mock `class-w3.html` / `class-w3-lookback.html` 构图等价，满足计划「Three.js 或等价 3D/canvas」。

## GO 五条（全满足）

| 判据 | 证据 |
|------|------|
| 进画 | 墙 + 黑板层 + 讲台 + 全身老师；状态「教室就绪」 |
| 三动作 | 正面 / 转身（无指臂）/ 指板（右臂高亮）/ 回头（右转看学生）可点切换 |
| 板文 = `scriptStep.body` | 当前步 `并把绝对值相加　(+3)+(+5)=+(3+5)` 来自 `SPIKE_STEPS`；口播条同步 |
| 无 overlay 完成态 | DOM `video` 数 = 0；无公式层当完成；无「LIVE」绿标 |
| 失败无假直播 | `ROOM_UNAVAILABLE` 文案页；状态「未就绪」；无循环片 |

截图：`all_docs/qa/evidence/edu/w3-spike.png`（指板进画）· `w3-spike-fail.png`（失败页）

静态：`test:edu-w3`「spike 无 video/overlay 完成」PASS。

## 明确不是

- **不是** CAP-ROOM-01/02/03 产品完成；T8 主舞台同交仍待做。
- **不是** 笔画级粉笔（D-STROKE 延期）。
- **不是** 家长咨询（家长仍半身 Live，进教室 403）。
- 老师为 mock 对齐的几何人体，非照片级网格。

## 产品闸

T8 可按本引擎把 `ClassPage` 半身主画面换成教室场景。失败态走 `ROOM_UNAVAILABLE`，禁止 overlay 公式顶替。
