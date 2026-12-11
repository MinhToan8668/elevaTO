@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "FILE=%~1"
if "%FILE%"=="" set /p FILE=Keo tha file Excel bang ke vao day roi Enter: 
set "FILE=%FILE:"=%"
python tracuu.py "%FILE%"
pause
