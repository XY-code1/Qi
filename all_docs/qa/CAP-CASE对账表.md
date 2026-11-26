<!-- cap-reconcile:v1 -->
# CAP ↔ CASE 对账表

> 冻结集 = F-001…F-134 + 教育 W1（CAP-ROLE/CONTENT/ORCH/TUTOR/DH/PAR/SAFE）。CASE 在实现波次编写。  
> 教育行：行为 | 视觉 **分列**；E2E 绿不得顶视觉 PASS。无 Key 时 CAP-DH 媒体允许 Blocked。

| CAP-ID | 分期 | 专题验收摘录（可测） | CASE | 行为证据 | 视觉证据 | 状态 | 备注 |
|--------|------|----------------------|------|----------|----------|------|------|
| F-001–F-010 | 本期必有 | 启停、health、SPA、smoke、Docker | — | — | — | 未开始 | |
| F-011–F-020 | 本期必有 | bootstrap 引导与鉴权 | — | — | — | 未开始 | |
| F-021–F-033 | 本期必有 | 通话配置含缺口字段 | CASE-CALL-HANGUP-001（F-032） | smoke 挂断后立即允许新会话 | N/A | 未开始（F-032 本轮修回归） | 其余配置项仍未专题验收 |
| F-034–F-054 | 本期必有 | 实时状态机、RTC、打断、WS 重连 | CASE-CALL-HANGUP-001（F-044/F-045） | smoke hangup→ended | 须舞台不遮挡 | 未开始（挂断回归本轮） | 无 Key 时媒体 Blocked；不得用本 CASE 顶替全集 GO |
| F-055–F-070 | 本期必有 | ticket 桥与上游 REST | — | smoke | N/A | 未开始 | |
| F-071–F-080 | 本期必有 | 音色目录与克隆 | — | — | — | 未开始 | 无公网则克隆提示 |
| F-081–F-087 | 本期必有 | 联系人 CRUD 置顶带入 | — | — | — | 未开始 | |
| F-088–F-093 | 本期必有 | OpenAI 聊天可关 | — | smoke 有假上游 | — | 未开始 | |
| F-094–F-104 | 本期必有 | 历史与转写幂等 | — | smoke | — | 未开始 | |
| F-105–F-111 | 本期必有 | 清理与无 CUDA 说明 | — | — | — | 未开始 | |
| F-112–F-119 | 本期必有 | 四入口与科技感舞台 | — | 手测 | mock 截图 | 未开始 | 阶段 3 出规范 |
| F-120–F-123 / F-133–F-134 | 本期增量 | 无痕开关、实时落库、按会话/主体查询、隔离 B | CASE-MEM-S1-001 / CASE-MEM-S5-001 | smoke 57/57 含进程重启 | N/A | Step 1+5 PASS | F-134：杀进程再拉起后消息/会话/设置仍在 |
| F-124–F-128 | 本期增量 | 异步摘要与融合 | CASE-MEM-S2-001 | smoke 35/35 | N/A | Step 2 PASS | 真融合需 OPENAI_*；无 Key 时 pending |
| F-129–F-131 | 本期增量 | 自动/手动注入 | CASE-MEM-S3-001 | smoke 41/41 | `all_docs/qa/evidence/step3-mem-toast.png`；`step3-memory-toggles.png` | Step 3 PASS | 通话中已注入下一通生效；无 rolling 时 toast「暂无历史记忆」 |
| F-132 | 本期增量 | 记忆管理界面 | CASE-MEM-S4-001 | smoke 50/50 | `all_docs/qa/evidence/step4-history-memory.png` | Step 4 PASS | 历史抽屉三区；无 rolling 时卡片空态 |
| CAP-ROLE-01–06 | 教育 W1 | 登录/绑定/同意/退出/隔离 | 待 `CASE-EDU-M1-ROLE` | — | login/register/bind mocks | 未开始 | 计划 T2–T4 |
| CAP-CONTENT-01 | 教育 W1 | 语数英预置可上课 | 待 `CASE-EDU-M2-BANK` | — | N/A | 未开始 | T5 |
| CAP-CONTENT-02 | 教育 W1 | 导入缺列全拒绝 | 待 `CASE-EDU-M2-BANK` | — | import.html | 未开始 | T6–T7 |
| CAP-CONTENT-03 | 教育 W1 | 今日可上课卡片 | 待 `CASE-EDU-M3-*` | — | student-home.html | 未开始 | T11 |
| CAP-ORCH-01–07 | 教育 W1 | 阶段机/隐藏模块/审计/互斥/隔离 | 待 `CASE-EDU-M3-ORCH-DH-TUTOR` | — | class.html 无 Agent 轨 | 未开始 | T8,T12,T16 |
| CAP-TUTOR-01–07 | 教育 W1 | 讲练策略与空库 | 同上 | — | class-drill.html | 未开始 | T9 |
| CAP-DH-01–07 | 教育 W1 | 真 Live 禁假/免配/打断/转写/失败 | 同上 + M4 consult | — | class.html / fail / parent-ask | 未开始 | 无 Key=Blocked |
| CAP-PAR-01–06 | 教育 W1 | 自动报告/真字段/不编造/禁改分 | 待 `CASE-EDU-M4-PARENT` | — | parent-home/report/ask/busy | 未开始 | T13–T15 |
| CAP-SAFE-01–05 | 教育 W1 | 拦截/摘要/Key/IDOR/禁人脸 | T16 + class-safe | — | class-safe.html | 未开始 | T9,T12,T16 |
