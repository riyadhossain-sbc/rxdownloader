@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js 22 or newer from https://nodejs.org & pause & exit /b 1)
call npm install || (pause & exit /b 1)
call npm run build || (pause & exit /b 1)
start "" http://localhost:4000
call npm start
pause
