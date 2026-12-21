@echo off
setlocal
title Lao Wu - Click to Play
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\play-server.ps1" %*
if errorlevel 1 (
  echo.
  echo The launcher could not start. Check the message above, then press any key to close.
  pause >nul
)
endlocal
