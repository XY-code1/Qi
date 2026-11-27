@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在停止占用 8787 的进程…
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":8787" ^| findstr "LISTENING"') do (
  echo 结束 PID %%P
  taskkill /PID %%P /F >nul 2>nul
)
echo 完成。
