@echo off
rem Keeps the bot running: restarts it 10 seconds after any crash.
cd /d "%~dp0"
:loop
node src/server.js >> logs\console.log 2>&1
timeout /t 10 /nobreak >nul
goto loop
