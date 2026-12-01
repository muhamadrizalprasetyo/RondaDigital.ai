@echo off
setlocal

cd /d "%~dp0"

echo Starting RondaDigital.ai...
echo.

if not exist "backend\.env" (
  echo [ERROR] backend\.env not found. Copy backend\.env.example to backend\.env and configure it.
  goto fail
)

if not exist "backend\.venv\Scripts\python.exe" (
  echo [ERROR] Backend virtual environment not found.
  echo Create it with: py -3.12 -m venv backend\.venv
  goto fail
)

if not exist "frontend\node_modules" (
  echo [ERROR] Frontend dependencies not found.
  echo Install them with: cd frontend ^&^& npm ci
  goto fail
)

if not exist "frontend\.env.local" (
  echo [ERROR] frontend\.env.local not found. Copy frontend\.env.local.example to frontend\.env.local.
  goto fail
)

where docker >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Docker CLI not found. Install Docker Desktop and reopen this window.
  goto fail
)

docker info >nul 2>&1
if errorlevel 1 (
  if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
    echo Starting Docker Desktop...
    start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
  )

  echo Waiting for Docker Engine...
  for /L %%i in (1,1,45) do (
    docker info >nul 2>&1
    if not errorlevel 1 goto docker_ready
    timeout /t 2 /nobreak >nul
  )

  echo [ERROR] Docker Engine did not start. Open Docker Desktop and try again.
  goto fail
)

:docker_ready
echo Starting MongoDB and Mosquitto...
docker compose up -d mongodb mosquitto
if errorlevel 1 (
  echo [ERROR] Could not start MongoDB and Mosquitto.
  goto fail
)

echo Waiting for database and MQTT ports...
powershell -NoProfile -Command "$deadline=(Get-Date).AddSeconds(45); do { $mongo=Test-NetConnection 127.0.0.1 -Port 27017 -InformationLevel Quiet; $mqtt=Test-NetConnection 127.0.0.1 -Port 1883 -InformationLevel Quiet; if ($mongo -and $mqtt) { exit 0 }; Start-Sleep -Seconds 2 } while ((Get-Date) -lt $deadline); exit 1"
if errorlevel 1 (
  echo [ERROR] MongoDB or Mosquitto did not become ready.
  echo Check Docker Desktop and run: docker compose logs mongodb mosquitto
  goto fail
)

start "RondaDigital Backend" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe -X utf8 -m uvicorn api:app --reload --host 127.0.0.1 --port 8000"
start "RondaDigital Frontend" /D "%~dp0frontend" cmd /k "npm run dev -- --hostname 127.0.0.1 --port 3000"

echo Waiting for the web applications...
timeout /t 8 /nobreak >nul
start "" "http://127.0.0.1:3000/login"

echo.
echo Frontend:  http://127.0.0.1:3000
echo Backend:   http://127.0.0.1:8000/docs
echo.
echo Keep the backend and frontend windows open while using the app.
pause
exit /b 0

:fail
echo.
pause
exit /b 1
