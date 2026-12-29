@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (python serve.py) else (py -3 serve.py)
if errorlevel 1 (
 echo Close older Warranted servers and check that Python 3 is installed.
 pause
)
