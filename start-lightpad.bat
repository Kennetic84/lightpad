@echo off
REM Lightpad - start bridge og aabn appen. Kraever Node.js (https://nodejs.org) - ingen andre installationer.
REM Flere netkort? Tilfoej fx:  start-lightpad.bat --iface 2.0.0.10
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js mangler. Hent det paa https://nodejs.org og proev igen. & pause & exit /b)
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8090"
node bridge\bridge.js %*
pause
