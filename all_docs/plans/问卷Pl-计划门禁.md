# 问卷 Pl · 计划门禁答卷

> 日期：2026-11-27 | 用户原话：**A**（按所列 ★ 默认确认，含 Pl-Exec=E1）  
> 对照卡：进入计划阶段整卡（2026-11-27）

| 题 | 确认值 |
|----|--------|
| Pl0 | **B** 按文件/REQ 可勾选（R-Depth=B，未用模块级 A） |
| Pl-Exec | **E1** 确认计划后连做 Task；失败停并汇报。≠ S3-Auto |
| Pl1 | **A** 全部已批教育 P0（REQ-E001–E062） |
| Pl2 | **A** 视觉已批，排入皮肤；引用 `edu-agent/mocks/` |
| Pl-Visual | 功能与视觉同交；UI Task 含 mock 路径；双门槛 GO；CAP 行为\|视觉分列 |
| Pl3 | **A** 2–5 分钟一步 |
| Pl4 / Pl-Test.7 | **A** 不写单元测试文件 |
| Pl-Test.0 | 沿用设计 S3-Auto |
| Pl-Test.1 | WHAT 全集 W1–W5 + W2v + W3b–W3h + W7（见计划测试专节） |
| Pl-Test.1b | A 每条 P0 主路径全链路 + L2 存储/phase 断言 |
| Pl-Test.1c–1f / 1i | A 强制负向 + W2v.1–.5 |
| Pl-Test.2 | M2+M3+M4+M5+M6+M6v（契约 + Oracle + Playwright L3 + run_all + 视觉落盘） |
| Pl-Test.3 | **S3-Auto** |
| Pl-Test.4 | **C** 跟测 + 里程碑切片 + 末段回归 |
| Pl-Test.5 | P1+P2+P3+P4+P5+P6 |
| Pl-Test.6 | A 本轮按手段执行 |
| Pl-Test.8 | Sec 冒烟 + Perf NFR 观察 |
| Pl-Test.9 | A P0 失败阻断下一里程碑 |
| Pl-Test.9v | 视觉失败不得标视觉 PASS；行为+视觉双列 |
| Pl-Test.12 | U1+U2+U3+U4 |
| Pl-Test.13 | A 阶段末只做回归 |
| Pl-Async | 挂钩：Live/WS 异步、advance 短事务、禁轮询冒充信令 |
| Pl-Concur | 挂钩：一学生一课互斥 |
| Pl-DB-Perf | LIMIT/WAL/短事务/migration |
| Pl-DB-Sec | 参数化、密码哈希、禁 Key 落库 |
| Pl-Comm | REST+WS+RTC 矩阵；禁假视频 |
| Pl-UI | 报告列表上限；学生端形态安全；对齐 mock |
| Pl-API | `/api/edu/*` 唯一教育入口 + 错误码 |
| Pl5 | M1 账号绑定 → M2 题库切片 → M3 编排+上课（含舞台皮肤）→ M4 报告家长 → M5 安全/导入/联调 |
| Pl6 | 与需求不做清单一致（学校端/App/多孩/旁听/商城等） |
