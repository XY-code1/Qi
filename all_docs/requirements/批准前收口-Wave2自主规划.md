# 批准前收口（Wave2 自主规划）

> 日期：2026-11-27 | 触发：TR0 ★包均已 B2（用户 `全部按默认`）  
> 状态：**收口完成**；需求已于 2026-11-27 用户原话「批准需求」批准

## 1. 覆盖率重算

- 对标分母 Denom：**87**（W1 的 82 + C-E094/095/096/097/135）  
- C-E098 政策行不扩分母（同 C-E076）  
- Covered：**87**  
- Coverage：**100%**（门槛 90%）  
- 结论：通过。本轮专题拆细脚注，未再增对标行。

## 2. 依赖 / 合成 / Spike 总表

```text
ROLE 学生登录
  → CURR 自检七年级下限
  → GRAPH 树+前置
  → DIAG 摸底（无 Live）
      → MASTERY 初值
      → PATH 写 path_items
  → 今日课 createLesson(pathItemId)
      → DH 真 Live
      → ORCH 讲练结
          → SAFE
          → TUTOR + QB2 抽题/错题
          → MASTERY.applyGrade
          → PATH 刷新（下课后天）
      → PARENT 报告 + 路径进度
```

| 专题 | 依赖 | Spike | NO-GO |
|------|------|-------|-------|
| TR-CURR | 种子包 | 无 | LLM 凑下限；1 KP 冒充 |
| TR-GRAPH | CURR | 无 | 扁平三行当树；环 |
| TR-DIAG | GRAPH+CURR+ROLE | 无 | 跳过摸底；现编卷；诊断页 Live |
| TR-MASTERY | DIAG 初值 | 无 | 口头改掌握 |
| TR-PATH | DIAG+GRAPH+MASTERY | 无 | Markdown 课表；LIMIT 1 |
| TR-QB-W2 | 题库+MASTERY | 无 | LLM 变式当标准卷 |

全部 **无 Spike**。W1 专题不重开。

## 3. Wave2 P0 冻结声明（待「批准需求」后写入 CAP 冻结表）

**进 Wave2（阻塞批准，B2 已同意）：**  
CAP-DIAG-01–07，CAP-GRAPH-01–04，CAP-CURR-01–05，CAP-MAST-01–05，CAP-PATH-01–08，CAP-QB2-01–05，CAP-PAR-PATH（E085）。

**不进 Wave2（有名可后/不做）：**  
重诊/草稿/陪诊；树编辑器；G8/G9 完整包；手改周计划；作业；完整仪表盘/周报；作文口语拍搜；IRT；跨学科前置。

**W1 已批 CAP 不裁减。** F 表不废止。

### B2.5 零人工意向汇总（供设计 D-Test）

| 专题 | B2.5 |
|------|------|
| TR-DIAG | 是 |
| TR-GRAPH | 是 |
| TR-CURR | 是 |
| TR-MASTERY | 是 |
| TR-PATH | 是 |
| TR-QB-W2 | 是 |

建议设计 **S3-Auto**：SC 须 API/DB 证据；ui-sim 覆盖今日课/诊断空态；禁止只点按钮。

## 4. 专题看板（B2 清零）

| 代号 | 状态 | 阻塞批准 |
|------|------|----------|
| TR-DIAG | 已完成 | 是 |
| TR-GRAPH | 已完成 | 是 |
| TR-CURR | 已完成 | 是 |
| TR-MASTERY | 已完成 | 是 |
| TR-PATH | 已完成 | 是 |
| TR-QB-W2 | 已完成 | 是 |

无「待 B2」混入已完成。
