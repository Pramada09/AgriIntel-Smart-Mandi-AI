@echo off
setlocal
cd /d "%~dp0"
python run_smart_mandi.py
if errorlevel 1 pause
