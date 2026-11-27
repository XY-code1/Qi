#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未检测到 Node.js。请安装 Node.js 20 或更高版本：https://nodejs.org/"
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "[错误] 需要 Node.js 20+，当前：$(node -v)"
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "[提示] 已从 .env.example 生成 .env。真实通话请填入 VIDU_API_KEY 后重启。"
fi

if [ ! -d node_modules ]; then
  echo "[1/3] 安装依赖…"
  npm install --no-audit --no-fund
else
  echo "[1/3] 已有 node_modules，跳过安装。"
fi

if [ ! -f web/dist/index.html ]; then
  echo "[2/3] 构建前端…"
  npm run build
else
  echo "[2/3] 已有 web/dist，跳过构建。"
fi

echo "[3/3] 启动服务 http://localhost:8787"
echo "数字人渲染在云端，本机不需要 CUDA / Python。"
exec npm start
