@echo off
setlocal enabledelayedexpansion

cd /d %~dp0

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js 20 LTS from https://nodejs.org/
  echo Then reopen your terminal and run this file again.
  exit /b 1
)

where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm not found. Please reinstall Node.js and ensure it is added to PATH.
  exit /b 1
)

echo [1/2] Installing dependencies...
call npm.cmd install
if errorlevel 1 exit /b 1

echo [2/2] Starting desktop dev...
call npm.cmd run desktop:dev

