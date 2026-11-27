# CASE-EDU-UISIM

> 关联：Pl-Test S3-Auto · T17 P0–P4 · 教育 UI CAP 视觉列（不顶替 DH 媒体）  
> 手段：L3 Playwright `npm run verify:uisim`

## 步骤

1. P0：学生登录页填写并点击登录 → `/s/home`；L2 `auth/me` role=student
2. P1：家长注册勾选同意、绑定孩子；学生首页见 STU-START
3. P2：coverage_gate --error；假 ID NOT_FOUND；BIND-SECOND 禁用；短 wait TIMEOUT
4. P3：开始上课见无 Key 失败文案；报告详情；导入空文件失败
5. P4：空库、保护模态、学生打开 `/p/reports`、问老师失败；截图机读

## 通过判据

打印 `UISIM_RUN_ALL_PASS`；17/17；禁止纯 API 冒充 L3。

## 本轮

- 执行：**PASS** `npm run verify:uisim` 17/17（2026-11-27）
- 视觉：`all_docs/qa/evidence/edu/uisim/uisim-p0-login.png` 等
