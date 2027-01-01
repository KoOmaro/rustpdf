@echo off
cd /d "%~dp0.."
node tools\notification-center.cjs
if errorlevel 1 pause
