@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Compilando e enviando o site para o GitHub Pages (build neste PC)...
node tools\publicar-pages.mjs --enviar
pause
