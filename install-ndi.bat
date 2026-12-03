@echo off
REM Lightpad - installer NDI-modulet (kun en gang). Kraever Node.js 20.19.5+ og internet.
REM Installer ogsaa NDI Tools / NDI Runtime fra https://ndi.video foer du bruger NDI.
cd /d "%~dp0"
call npm install grandi --no-audit --no-fund
if errorlevel 1 (echo. & echo Installationen fejlede - se fejlen ovenfor. & pause & exit /b)
echo.
echo NDI-modulet er installeret. Start Lightpad med start-lightpad.bat og slaa "Send NDI" til under Output.
pause
