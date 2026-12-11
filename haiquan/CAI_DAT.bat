@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Cai thu vien cho tool tra cuu to khai HQ...
python -m pip install -r requirements.txt
echo OCR captcha offline (cai loi van chay duoc bang Gemini hoac go tay):
python -m pip install ddddocr
if not exist config.json copy config.mau.json config.json >nul
echo.
echo Xong. Mo config.json de dien Gemini API key (neu co), MST, CCCD.
pause
