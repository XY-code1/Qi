<!-- cap-reconcile:v1 -->
# CAP ↔ CASE 对账表

> 冻结集 = F-001…F-134 + 教育 W1 + Wave2 + **教育 Wave3**（CAP-TALK/ROOM/BOARD/EVID）。CASE 在实现波次编写。  
> 教育行：行为 | 视觉 **分列**；E2E 绿不得顶视觉 PASS。无 Key 时 CAP-DH 媒体允许 Blocked。

| CAP-ID | 分期 | 专题验收摘录（可测） | CASE | 行为证据 | 视觉证据 | 状态 | 备注 |
|--------|------|----------------------|------|----------|----------|------|------|
| F-001–F-010 | 本期必有 | 启停、health、SPA、smoke、Docker | CASE-F-PLAT | `test:f-plat` 27/27；smoke 59/59 | N/A（Docker 仅 compose 文件） | PASS | F-006 未实跑容器 |
| F-011–F-020 | 本期必有 | bootstrap 引导与鉴权 | CASE-F-BOOT-AUTH | f-plat health/bootstrap/401/uploads；ticket 一次性 smoke | `f-unconfigured.png` `f-gate.png` `f-voices.png` `f-contacts.png` | 行为 PASS；视觉见统一登录 CHG | 人员门改为 `/login`；ACCESS_TOKEN 空仍匿名 API（F-016 未自裁） |
| F-021–F-033 | 本期必有 | 通话配置含缺口字段 | CASE-CALL-HANGUP-001（F-032） | smoke 挂断后立即允许新会话 | N/A | 未开始（F-032 本轮修回归） | 其余配置项仍未专题验收 |
| F-034–F-054 | 本期必有 | 实时状态机、RTC、打断、WS 重连 | CASE-CALL-HANGUP-001（F-044/F-045） | smoke hangup→ended | 须舞台不遮挡 | 未开始（挂断回归本轮） | 无 Key 时媒体 Blocked；不得用本 CASE 顶替全集 GO |
| F-055–F-070 | 本期必有 | ticket 桥与上游 REST | — | smoke | N/A | 未开始 | |
| F-071–F-080 | 本期必有 | 音色目录与克隆 | — | — | — | 未开始 | 无公网则克隆提示 |
| F-081–F-087 | 本期必有 | 联系人 CRUD 置顶带入 | — | — | — | 未开始 | |
| F-088–F-093 | 本期必有 | OpenAI 聊天可关 | — | smoke 有假上游 | — | 未开始 | |
| F-094–F-104 | 本期必有 | 历史与转写幂等 | — | smoke | — | 未开始 | |
| F-105–F-111 | 本期必有 | 清理与无 CUDA 说明 | CASE-F-OPS | f-plat 400 信封/无 X-Powered-By/横幅无密钥；cleanup 静态 | start/README CUDA | PASS | 105–107 为静态扫描，未等到 15min |
| F-112–F-119 | 本期必有 | 四入口与科技感舞台 | CASE-F-UI | 四入口可点；统一登录门；未配 Key 引导 | `ftable/f-call.png` 等 | 行为 PASS；视觉见统一登录 CHG | 原产品舞台媒体未在本行点「聊」；RTC 见 CAP-DH |
| F-120–F-123 / F-133–F-134 | 本期增量 | 无痕开关、实时落库、按会话/主体查询、隔离 B | CASE-MEM-S1-001 / CASE-MEM-S5-001 | smoke 57/57 含进程重启 | N/A | Step 1+5 PASS | F-134：杀进程再拉起后消息/会话/设置仍在 |
| F-124–F-128 | 本期增量 | 异步摘要与融合 | CASE-MEM-S2-001 | smoke 35/35 | N/A | Step 2 PASS | 真融合需 OPENAI_*；无 Key 时 pending |
| F-129–F-131 | 本期增量 | 自动/手动注入 | CASE-MEM-S3-001 | smoke 41/41 | `all_docs/qa/evidence/step3-mem-toast.png`；`step3-memory-toggles.png` | Step 3 PASS | 通话中已注入下一通生效；无 rolling 时 toast「暂无历史记忆」 |
| F-132 | 本期增量 | 记忆管理界面 | CASE-MEM-S4-001 | smoke 50/50 | `all_docs/qa/evidence/step4-history-memory.png` | Step 4 PASS | 历史抽屉三区；无 rolling 时卡片空态 |
| CAP-ROLE-01–06 | 教育 W1 | 登录/绑定/同意/退出/隔离 | CASE-EDU-M1-ROLE | `npm run test:edu-m1` 13/13 | `all_docs/qa/evidence/edu/m1-login.png` `m1-register.png` `m1-bind.png` | 行为 PASS；视觉 PASS（登录/注册/绑定） | T2–T4；学生首页皮肤仍 T11 |
| CAP-CONTENT-01 | 教育 W1 | 语数英预置可上课 | CASE-EDU-M1-ROLE 含 subjects | `test:edu-m1` 语数英 ready | N/A | 行为 PASS | T5；上课皮肤 T11 |
| CAP-CONTENT-02 | 教育 W1 | 导入缺列全拒绝 | CASE-EDU-M1-ROLE 含 import | 缺列 422；合法 n=1 | `m1-import-reject.png` 缺「解析」全拒绝 | 行为 PASS；视觉 PASS | T6–T7 |
| CAP-CONTENT-03 | 教育 W1 | 今日可上课卡片 | CASE-EDU-M3-ORCH-DH-TUTOR | 语数英 STU-START；无包 STU-DISABLED | `m3-stu-home.png` `m3-stu-home-empty.png` | 行为 PASS；视觉 PASS | T11；空态 `?visual=empty` |
| CAP-ORCH-01–07 | 教育 W1 | 阶段机/隐藏模块/审计/互斥/隔离 | CASE-EDU-M3 + M4 | m3 阶段机；m4 家长忙线 409 | `m3-class.png`；`m4-par-busy.png` | 行为 PASS；视觉 PASS | T8/T12/T15 |
| CAP-TUTOR-01–07 | 教育 W1 | 讲练策略与空库 | 同上 | 答错支架/答对变式/空包 TUTOR_NO_PACK | `m3-class-drill.png` | 行为 PASS；视觉 PASS | T9 |
| CAP-DH-01–07 | 教育 W1 | 真 Live 禁假/免配/打断/转写/失败 | CASE-EDU-DH-LIVE + M3/M4 | 失败码 503；live-media ATTACH waiting、TICKET wsPath、远端 videoW=768、忙线 409 | `dh-stu-live.png` `dh-stu-interrupt.png` `dh-par-consult.png`；失败态仍 `m3-class-fail.png` | 失败码行为 PASS；**媒体 PASS**（01/02/03） | 本地假摄像头允许；远端 Vidu 实帧。05 INT 可点+教师转写；06 教师侧转写。不得顶 F 表 GO |
| CAP-PAR-01–06 | 教育 W1 | 自动报告/真字段/不编造/禁改分 | CASE-EDU-M4-PARENT | `test:edu-m4` 17/17 结课出报告/越权/禁改分 | `m4-par-home.png` `m4-par-empty.png` `m4-par-report.png` `m4-par-ask.png` `m4-par-busy.png` | 行为 PASS；视觉 PASS | T13–T15 |
| CAP-SAFE-01–05 | 教育 W1 | 拦截/摘要/Key/IDOR/禁人脸 | CASE-EDU-M3 + M4 + M5-CONTRACT | SAFE_HIT；IDOR 403/404；uploads uuid；无轮询 /signal | `m3-class-safe.png` | 行为 PASS；视觉 PASS（拦截模态）；禁人脸入口无新增 | T9/T12/T15/T16 |
| CAP-DIAG-01–07 | 教育 Wave2 | 摸底、禁跳过、库内卷、掌握初值 | CASE-EDU-W2-PATH | `test:edu-w2` 组卷 8–16、过程无 answer、skip 400、家长 403、submit masteryInit | `w2-diag-empty.png`；作答屏 ui-sim 进 `/s/diag` | 行为 PASS；视觉 PASS（空态） | 无跳过、无陪诊 Live |
| CAP-GRAPH-01–04 | 教育 Wave2 | 知识树与前置 | CASE-EDU-W2-PATH | `GET /graph` 数学 8 章；九年级空数组 | N/A（数据）首页 KP 名间接 | 行为 PASS | 种子含 prereq；环检测在加载 |
| CAP-CURR-01–05 | 教育 Wave2 | 七年级包下限与空态 | CASE-EDU-W2-PATH | 数 8/24/3、语 6/18/3、英 8/20+/3；G9 DIAG_NO_PACK | `w2-today-need-diag.png`；`?visual=empty` G9 文案 | 行为 PASS；视觉 PASS | 不写空路径 |
| CAP-MAST-01–05 | 教育 Wave2 | 掌握四态与证据 | CASE-EDU-W2-PATH | 交卷 init；课中 applyGrade+event；禁口头 | `w2-parent-path.png` 12/24 | 行为 PASS；视觉 PASS（家长数字） | 连续 2 正才 mastered |
| CAP-PATH-01–08 | 教育 Wave2 | 路径落库与今日课 | CASE-EDU-W2-PATH | 诊断后有 items；无 pathItem 422；开课 kp 对齐 | `w2-today.png` `w2-week.png` | 行为 PASS；视觉 PASS | 替换 W1 LIMIT 1 主路径 |
| CAP-QB2-01–05 | 教育 Wave2 | 错题/组练/难度 | CASE-EDU-W2-PATH | 课中错题入本；generated 422；drawByKp | `w2-wrong.png` | 行为 PASS；视觉 PASS | 无「AI 出类似题」按钮 |
| CAP-PAR-PATH | 教育 Wave2 | 家长路径进度 | CASE-EDU-W2-PATH | `GET /mastery` n/总；下一步 KP | `w2-parent-path.png` | 行为 PASS；视觉 PASS | ≠ 完整仪表盘；无 80% 假进度 |
| CAP-TALK-01–09 | 教育 Wave3 | 分类接话、前置短答、芯片、低置信不改学情 | CASE-EDU-W3-TALK | `test:edu-w3` 分类/低置信/禁换课；uisim talk 黄条 | `w3-talk.png` | 行为 PASS；视觉 PASS | 芯片只读；无「我会了」；**不得**顶 F 表 / 本期 GO |
| CAP-ROOM-01–06 | 教育 Wave3 | 远程教室主舞台、动作、失败可见、家长半身 | CASE-EDU-W3-ROOM | `test:edu-w3` ready/pose/fail/家长403；m3 分码；uisim CLS-ROOM | `w3-class.png` `w3-lookback.png` `w3-fail.png` `w3-spike.png` | 行为 PASS；视觉已重采真人讲台（夹具为照片占位） | S-ROOM-01 spike 仍几何；产品教室=讲台 Live 数字人；无 Key 音频 Blocked；**不得**顶 F 表 GO |
| CAP-BOARD-01–06 | 教育 Wave3 | 逐步板书、口播对齐、禁假写 | CASE-EDU-W3-BOARD | `test:edu-w3` body/空板/overlay/口播绑步；uisim empty/drill | `w3-empty.png` `w3-drill.png` | 行为 PASS；视觉 PASS | 练习叠教室；空板口讲；**不得**顶 F 表 GO |
| CAP-EVID-01–06 | 教育 Wave3 | 证据闸；猜测/ASR 单独不够 | CASE-EDU-W3-EVID | `test:edu-w3` 猜测/ASR/会了/课中锁 | N/A | 行为 PASS；视觉 N/A | 闸无独立屏；**不得**顶 F 表 GO |
