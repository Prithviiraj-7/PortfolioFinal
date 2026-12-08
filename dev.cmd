@echo off
setlocal
set "site=%~dp0public"
set "port=4173"
if not "%~1"=="" set "port=%~1"
if exist "%LocalAppData%\Programs\Python\Python310\python.exe" (
  "%LocalAppData%\Programs\Python\Python310\python.exe" -m http.server "%port%" --bind 127.0.0.1 --directory "%site%"
) else (
  py -3 --version >nul 2>&1
  if errorlevel 1 (
    python -m http.server "%port%" --bind 127.0.0.1 --directory "%site%"
  ) else (
    py -3 -m http.server "%port%" --bind 127.0.0.1 --directory "%site%"
  )
)
