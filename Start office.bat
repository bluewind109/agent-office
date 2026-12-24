@echo off
rem Double-click to open the office. Drag a project folder onto this file to add it.
title Agent office
cd /d "%~dp0"
if exist "%~dp0node\node.exe" set "PATH=%~dp0node;%PATH%"
where node >nul 2>nul
if errorlevel 1 goto nonode
node start.js %*
echo.
pause
exit /b

:nonode
echo Agent office needs Node.js. Install the LTS version from https://nodejs.org
echo and then double-click this file again.
echo.
pause
