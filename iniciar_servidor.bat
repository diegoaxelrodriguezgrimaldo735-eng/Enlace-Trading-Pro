@echo off
echo 🚀 Encendiendo el servidor backend de Python...
python -m uvicorn panel:app --reload
pause