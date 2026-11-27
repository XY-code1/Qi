# 问卷 D · Wave2 设计门禁（已答）

> 日期：2026-11-27 | 用户原话：`A`（按所列 ★ 默认确认）  
> 需求：已批准 `2026-11-27-Wave2自主规划-需求.md`

| 题 | 确认值 |
|----|--------|
| D0 技术深度 | **B** 接口字段 + migration 要点 |
| D0b V-Depth | **B** 高保真 + tokens（新屏） |
| V-Scope | Wave2 新屏；上课舞台沿用已批皮肤 |
| 设计引擎 / 模板 | **沿用** edu-agent T2 tokens，不新选 Open Design / StyleSeed |
| D-Stack | **A 沿用** Node20 Vue3 Express SQLite Vidu AliRTC |
| D-Proc | **A 沿用** 生产单进程 8787；Vite 5180 |
| D-Lang | 仅中文；错误中文 + 英文 code |
| R-Env / D-DB / D-Test | **沿用 W1**（bat+现端口、SQLite WAL、S3-Auto） |
| D-Async/Loop/Concur/Comm | 沿用 W1；路径引擎同步短事务；禁止 LLM 选 KP |
| B-List | 错题/周计划：搜索或按日；无拖改/批删 |
| B-Model | 学生/家长仍不露出模型设置 |
| 专利 L0 | 沿用：本期不做完整筛查 |
