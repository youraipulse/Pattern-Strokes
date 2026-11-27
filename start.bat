@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto fallback
for %%V in (3.11 3.12 3.13) do (
  py -%%V -c "import sys" >nul 2>nul
  if not errorlevel 1 (
    py -%%V launch.py %*
    goto finish
  )
)
:fallback
python launch.py %*
:finish
if errorlevel 1 pause
