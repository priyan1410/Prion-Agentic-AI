@echo off
title Orb Assistant - Setup
echo.
echo  ============================================
echo   Orb Assistant - Project Setup
echo  ============================================
echo.

:: Step 1: Backend
echo [1/3] Installing backend dependencies...
cd /d "%~dp0backend"
call npm install
if errorlevel 1 (
    echo [ERROR] npm install failed
    pause
    exit /b 1
)
echo [OK] Backend dependencies installed
echo.

:: Step 2: Flutter create (generates windows runner)
echo [2/3] Setting up Flutter project...
cd /d "%~dp0orb_app"
call flutter create --org com.orbassistant --project-name orb_app --platforms windows .
echo [OK] Flutter project initialized
echo.

:: Step 3: Flutter pub get
echo [3/3] Getting Flutter dependencies...
call flutter pub get
if errorlevel 1 (
    echo [ERROR] flutter pub get failed
    pause
    exit /b 1
)
echo [OK] Flutter dependencies installed
echo.

echo  ============================================
echo   Setup Complete!
echo  ============================================
echo.
echo   To run the app:
echo     1. cd backend ^&^& npm run dev
echo     2. cd orb_app ^&^& flutter run -d windows
echo.
echo   Or use start.bat for one-click launch.
echo.
pause
