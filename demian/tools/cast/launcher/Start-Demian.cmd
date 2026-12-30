@echo off
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 goto python
node.exe serve.mjs --open
goto end
:python
where py.exe >nul 2>nul
if errorlevel 1 goto missing
echo Open http://127.0.0.1:8751/ in your browser
py.exe -3 -m http.server 8751 --bind 127.0.0.1 --directory Practice
goto end
:missing
echo Please install Node.js or Python 3, then try again.
:end
pause
