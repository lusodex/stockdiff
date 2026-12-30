@echo off
setlocal
where py.exe >nul 2>&1
if not errorlevel 1 goto launcher
set "bundled=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%bundled%" goto local
python "%~dp0stockdiff.py" %*
exit /b %errorlevel%
:launcher
py -3 "%~dp0stockdiff.py" %*
exit /b %errorlevel%
:local
"%bundled%" "%~dp0stockdiff.py" %*
exit /b %errorlevel%
