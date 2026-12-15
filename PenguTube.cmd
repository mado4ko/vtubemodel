@echo off
setlocal
cd /d "%~dp0"
if not defined PENGU_PORT set "PENGU_PORT=17863"
node "studio\server.js" --open
if errorlevel 1 pause
