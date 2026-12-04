@echo off
REM Lightpad - starts the bridge and opens the app. Needs Node.js (https://nodejs.org) - nothing else.
REM Several network cards? Add e.g.:  start-lightpad.bat --iface 2.0.0.10
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is missing. Get it from https://nodejs.org and try again. & pause & exit /b)
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8090"
node bridge\bridge.js %*
pause
