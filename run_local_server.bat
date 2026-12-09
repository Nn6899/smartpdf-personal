@echo off
cd /d "D:\Downloads\cover_app"
echo Dang khoi dong SmartPDF Personal tai http://localhost:4173 ...
start "" http://localhost:4173
python -m http.server 4173
