@echo off
chcp 65001 >nul
title Dustline Rally - servidor local
cd /d "%~dp0web"
echo.
echo  Dustline Rally - abrindo com 3D na pista
echo  (deixe esta janela aberta enquanto joga; feche para encerrar)
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo  Node.js nao encontrado. Instale em https://nodejs.org e tente de novo.
  pause
  exit /b 1
)
if not exist node_modules (
  echo  Primeira vez: instalando o que o jogo precisa...
  call npm install
)
start "" /min cmd /c "timeout /t 4 /nobreak >nul & start http://127.0.0.1:5173/"
call npm run dev
pause
