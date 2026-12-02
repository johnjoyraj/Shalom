@echo off
title Shalom Kerala Stores - Operations Reminder Watcher
cd /d "%~dp0"
echo Starting Shalom Kerala Stores Background Reminder Watcher...
py run_shalom_reminders.py
pause
