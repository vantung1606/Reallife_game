@echo off
rem Double-click to play: starts the database and the server, then opens the game.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Tools\dev.ps1" start
if errorlevel 1 (pause & exit /b 1)
start "" http://127.0.0.1:8090
