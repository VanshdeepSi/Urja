@echo off
setlocal
cd /d "%~dp0"
curl.exe --silent --fail --max-time 2 http://127.0.0.1:5400/ | findstr.exe /C:"Daastan-e URJA" >nul
if not errorlevel 1 (
  start "" "http://127.0.0.1:5400/"
  exit /b
)
call npm.cmd run dev -- --open
if errorlevel 1 pause
