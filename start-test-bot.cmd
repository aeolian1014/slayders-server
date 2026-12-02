@echo off
cd /d "%~dp0"
set ENV_FILE=.env.test
echo Starting Slayders Test Bot (@SlaydersTest_bot) on http://localhost:8788/?dev=1315489790 ...
node src/server.js
