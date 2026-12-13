@echo off
if not exist C:\run mkdir C:\run
copy /y C:\share\run-vm.ps1 C:\run\run-vm.ps1 >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\run\run-vm.ps1 > C:\out\launch-stdout.txt 2>&1
