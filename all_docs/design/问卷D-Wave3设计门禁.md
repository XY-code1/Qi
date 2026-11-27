# 问卷 D · Wave3 设计门禁（已答）

> 日期：2026-11-27 | 用户原话：`A`（按所列 ★ 默认确认）  
> 需求：已批准 `2026-11-27-Wave3远程讲台-需求.md`

| 题 | 确认值 |
|----|--------|
| D-Tech-Depth | **B** 接口字段 + migration 要点 |
| V-Depth | **B** 高保真 + 沿用 edu-agent tokens |
| V-Scope | **V1** Wave3 学生课教室屏；家长咨询与路径屏不重画 |
| 设计引擎 / 模板 | **沿用** edu-agent T2 tokens |
| 教室渲染倾向 | **A** 自建教室空间 + 全身 pose + 真板层；音频/转写沿用真通道 |
| D-Stack | **A 沿用** Node20 Vue3 Express SQLite Vidu AliRTC |
| D-Proc | **A 沿用** 生产单进程 8787；Vite 5180 |
| D-Lang | 仅中文；错误中文 + 英文 code |
| R-Env / D-DB | **沿用 W1**（bat+现端口、SQLite WAL） |
| D-Async/Loop/Concur/Comm | 沿用；分类可异步；写库过 EvidenceGate 短事务 |
| D-Test | **S3-Auto**；无单测文件；专题 SC 对锁 |
| B-List | 无新业务列表；错题/周计划沿用 Wave2 |
| B-Model | 学生/家长仍不露出模型设置 |
| 专利 L0 | 沿用：本期不做完整筛查 |
