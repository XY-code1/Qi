<!-- cap-freeze:v1 -->
# 本期必有 CAP 冻结清单

> 改集合须用户书面同意 + `all_docs/changes/`。  
> 原产品 ID：`功能编号对照表.md` 的 **F-xxx**（不废止）。  
> 教育 W1 ID：专题 L3 的 **CAP-ORCH/DH/TUTOR/PAR/SAFE/ROLE** + **CAP-CONTENT-01–03**。  
> 教育 Wave2 ID：专题 L3 的 **CAP-DIAG / GRAPH / CURR / MAST / PATH / QB2** + **CAP-PAR-PATH**（`2026-11-27-Wave2自主规划-需求.md`）。  
> 教育 Wave3 ID：专题 L3 的 **CAP-TALK / ROOM / BOARD / EVID**（`2026-11-27-Wave3远程讲台-需求.md`）。

## 冻结行（本期必有）

| CAP-ID | 波次 | 来源摘要 | 允许状态 |
|--------|------|----------|----------|
| F-001–F-010 | 本期必有 | 平台、启停脚本、README、Docker(P2)、smoke | PASS 或用户书面 DEFER |
| F-011–F-020 | 本期必有 | bootstrap / 鉴权 / uploads 公开 | PASS 或用户书面 DEFER |
| F-021–F-033 | 本期必有 | 通话配置（含知识库 URI、空闲超时、高级参数） | PASS 或用户书面 DEFER |
| F-034–F-054 | 本期必有 | 运行时、AliRTC、打断、统一发起、WS 重连、RTC 失败指引 | PASS 或用户书面 DEFER |
| F-055–F-070 | 本期必有 | 信令桥 + Vidu/custom 上游 | PASS 或用户书面 DEFER |
| F-071–F-080 | 本期必有 | 音色目录与克隆 | PASS 或用户书面 DEFER |
| F-081–F-087 | 本期必有 | 联系人含置顶 | PASS 或用户书面 DEFER |
| F-088–F-093 | 本期必有 | OpenAI 聊天（未配则隐藏，代码仍实现） | PASS 或用户书面 DEFER |
| F-094–F-104 | 本期必有 | 历史、转写幂等回存 | PASS 或用户书面 DEFER |
| F-105–F-111 | 本期必有 | 僵尸清理、错误信封、无 GPU 说明 | PASS 或用户书面 DEFER |
| F-112–F-119 | 本期必有 | 四入口 + 舞台核心 + 状态/字幕/波形/空错态 | PASS 或用户书面 DEFER |
| F-120–F-134 | 本期增量 | 长期记忆（隔离 B：联系人/形象） | PASS 或用户书面 DEFER |
| CAP-ROLE-01–06 | 教育 W1 | 学生/家长登录、一对一绑定、同意、退出、服务端隔离 | PASS 或用户书面 DEFER |
| CAP-CONTENT-01 | 教育 W1 | 语数英人教预置包（REQ-E060） | PASS 或用户书面 DEFER |
| CAP-CONTENT-02 | 教育 W1 | 表格导入一小包（REQ-E061） | PASS 或用户书面 DEFER |
| CAP-CONTENT-03 | 教育 W1 | 今日可上课（REQ-E062） | PASS 或用户书面 DEFER |
| CAP-ORCH-01–07 | 教育 W1 | 课时阶段机、隐藏子模块、审计、答案降级、一课互斥、隔离 | PASS 或用户书面 DEFER |
| CAP-TUTOR-01–07 | 教育 W1 | 选科、讲解、对/错/拉回、讲练结、空库不装练 | PASS 或用户书面 DEFER |
| CAP-DH-01–07 | 教育 W1 | 学生/家长真 Live、禁假、免配表、打断插话、转写、失败可见 | PASS 或用户书面 DEFER；无 Key 时媒体 **Blocked** |
| CAP-PAR-01–06 | 教育 W1 | 自动报告、真字段、历史、不编造、告警、禁改分 | PASS 或用户书面 DEFER |
| CAP-SAFE-01–05 | 教育 W1 | 适龄拦截、摘要、Key/PII、IDOR、禁人脸鉴定 | PASS 或用户书面 DEFER |
| CAP-DIAG-01–07 | 教育 Wave2 | 摸底诊断、禁跳过、库内客观题、掌握初值 | PASS 或用户书面 DEFER |
| CAP-GRAPH-01–04 | 教育 Wave2 | 七年级知识树、前置边、G8/G9 空树 | PASS 或用户书面 DEFER |
| CAP-CURR-01–05 | 教育 Wave2 | 七年级章/KP/题下限自检、G8/G9 空态 | PASS 或用户书面 DEFER |
| CAP-MAST-01–05 | 教育 Wave2 | 掌握四态、只认作答证据 | PASS 或用户书面 DEFER |
| CAP-PATH-01–08 | 教育 Wave2 | 路径落库、今日课、周视图、开课绑 pathItem | PASS 或用户书面 DEFER |
| CAP-QB2-01–05 | 教育 Wave2 | 错题本、按 KP 组练、难度分层 | PASS 或用户书面 DEFER |
| CAP-PAR-PATH | 教育 Wave2 | 家长路径进度只读（非完整仪表盘） | PASS 或用户书面 DEFER |
| CAP-TALK-01–09 | 教育 Wave3 | 课中接话分类、前置短答、阶段芯片、低置信不改学情 | PASS 或用户书面 DEFER |
| CAP-ROOM-01–06 | 教育 Wave3 | 学生课远程教室、转身指板回头、失败可见、家长不进教室 | PASS 或用户书面 DEFER；S-ROOM-01 NO-GO 不得 overlay 冒充 |
| CAP-BOARD-01–06 | 教育 Wave3 | 板书逐步真内容、口播对齐、禁 overlay 完成态 | PASS 或用户书面 DEFER |
| CAP-EVID-01–06 | 教育 Wave3 | 证据包才换阶段/掌握/路径；ASR 不得单独写库 | PASS 或用户书面 DEFER |

无 Key 时 F-038、CAP-DH-01/02 等真实媒体项允许验收状态为 **Blocked（缺 VIDU_API_KEY）**，不得用假视频改 PASS。  
F-124–F-128 无 `OPENAI_*` 时允许 **Blocked（缺摘要模型）**，不得用假摘要改 PASS。

## 变更日志（只追加）

| 日期 | 变更 | 用户依据 |
|------|------|----------|
| 2026-11-21 | 初建骨架 | 新项目 T5 强制落盘 |
| 2026-11-21 | 冻结 F-001…F-119 全集 | 用户书面「认可这张 F 表」 |
| 2026-11-21 | 追加 F-120…F-134 长期记忆 | 用户确认任务书 + 隔离方案「B」 |
| 2026-11-27 | 追加教育 W1 CAP-ROLE/CONTENT/ORCH/TUTOR/DH/PAR/SAFE | 计划门禁用户原话「A」；计划 `2026-11-27-初中教育智能体-plan.md` |
| 2026-11-27 | 追加教育 Wave2 CAP-DIAG/GRAPH/CURR/MAST/PATH/QB2/PAR-PATH | 用户原话「批准需求」；`2026-11-27-Wave2自主规划-需求.md` |
| 2026-11-27 | 追加教育 Wave3 CAP-TALK/ROOM/BOARD/EVID | 用户原话「批准需求」；`2026-11-27-Wave3远程讲台-需求.md` |
