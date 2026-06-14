@echo off
title Orb Assistant
echo.
echo  ============================================
echo   Orb Assistant - Starting Services
echo  ============================================
echo.

:: Set PATH to include node and flutter
set PATH=C:\Program Files\nodejs;c:\Projects\VsCode\Fun mall\flutter_sdk\bin;%PATH%

:: Start Node.js backend
echo [1/2] Starting Node.js backend...
cd /d "%~dp0backend"
start /b cmd /c "npm run dev 2>&1"
echo       Backend starting on http://localhost:3939
echo.

:: Wait for backend to start
timeout /t 3 /nobreak > nul

:: Start Flutter app
echo [2/2] Launching Flutter desktop app...
cd /d "%~dp0orb_app"
start /b cmd /c "flutter run -d windows 2>&1"
echo       Flutter app launching...
echo.
echo  ============================================
echo   Both services starting. Press Ctrl+C to stop.
echo  ============================================
echo.
pause
