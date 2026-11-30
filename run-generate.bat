@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [%date% %time%] generate start >> generate.log
call npm run generate >> generate.log 2>&1
echo [%date% %time%] generate end >> generate.log
