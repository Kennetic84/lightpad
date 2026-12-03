@echo off
REM Lightpad - start bridge og aabn appen. Kraever Node.js (https://nodejs.org) - ingen andre installationer.
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js mangler. Hent det paa https://nodejs.org og proev igen. & pause & exit /b)
start "" http://localhost:8090
node bridge\bridge.js %*
pause
