@echo off
REM Lightpad - updates THIS folder to the newest version from GitHub.
REM Keeps node_modules (the NDI module), media-cache and yt-dlp, so you never have to run install-ndi.bat again.
cd /d "%~dp0"
echo Downloading the newest Lightpad ...
set "TMPD=%TEMP%\lightpad-update"
if exist "%TMPD%" rmdir /s /q "%TMPD%"
mkdir "%TMPD%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing 'https://github.com/Kennetic84/lightpad/archive/refs/heads/main.zip' -OutFile '%TMPD%\lp.zip'; Expand-Archive -Force '%TMPD%\lp.zip' '%TMPD%'"
if not exist "%TMPD%\lightpad-main\index.html" (echo. & echo The download failed - check the internet connection and try again. & pause & exit /b)
robocopy "%TMPD%\lightpad-main" "%~dp0." /E /NFL /NDL /NJH /NJS /NP /XD node_modules media-cache .git /XF yt-dlp.exe >nul
rmdir /s /q "%TMPD%"
echo.
echo Lightpad is up to date in this folder. Close the old bridge window and start start-lightpad.bat again.
pause
