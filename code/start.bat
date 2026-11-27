@echo off
chcp 65001 >nul
title Aether Link · 实时数字人
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js。请安装 Node.js 20 或更高版本：https://nodejs.org/
  pause
  exit /b 1
)

node -e "process.exit(Number(process.versions.node.split('.')[0])>=20?0:1)"
if errorlevel 1 (
  echo [错误] 需要 Node.js 20+，当前版本：
  node -v
  pause
  exit /b 1
)

if not exist .env (
  copy .env.example .env >nul
  echo [提示] 已从 .env.example 生成 .env。真实通话请填入 VIDU_API_KEY 后重启。
)

if not exist node_modules (
  echo [1/3] 安装依赖（首次约 1~3 分钟）...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [错误] 依赖安装失败。请检查网络；若 better-sqlite3 编译失败，请安装 Windows 构建工具。
    pause
    exit /b 1
  )
) else (
  echo [1/3] 已有 node_modules，跳过安装。
)

if not exist web\dist\index.html (
  echo [2/3] 构建前端...
  call npm run build
  if errorlevel 1 (
    echo [错误] 前端构建失败。
    pause
    exit /b 1
  )
) else (
  echo [2/3] 已有 web\dist，跳过构建。
)

echo [3/3] 启动服务 http://localhost:8787
echo 数字人渲染在云端，本机不需要 CUDA / Python。
call npm start
pause
