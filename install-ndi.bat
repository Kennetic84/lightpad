@echo off
REM Lightpad - installs the NDI module (only once). Needs Node.js 20.19.5+ and internet.
REM Also install NDI Tools / NDI Runtime from https://ndi.video before using NDI.
cd /d "%~dp0"
call npm install grandi --no-audit --no-fund
if errorlevel 1 (echo. & echo The install failed - see the error above. & pause & exit /b)
echo.
echo The NDI module is installed. Start Lightpad with start-lightpad.bat and turn on "Send NDI" under Output.
pause
