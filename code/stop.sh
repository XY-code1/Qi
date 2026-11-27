#!/usr/bin/env bash
set -euo pipefail
PIDS="$(lsof -tiTCP:8787 -sTCP:LISTEN 2>/dev/null || true)"
if [ -z "$PIDS" ]; then
  echo "8787 上没有监听进程。"
  exit 0
fi
echo "结束 PID: $PIDS"
kill $PIDS
echo 完成。
