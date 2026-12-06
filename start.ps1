# ==============================================================================
# One-Command Complete Project Launcher (Windows PowerShell)
# Usage: .\start.ps1
# ==============================================================================
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$PyExe = Join-Path $BackendDir "venv\Scripts\python.exe"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  AI Sales & CRM Platform — Starting All Services" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# 1. Start Docker infra containers
Write-Host "[1/5] Starting Docker containers (postgres, redis, maps_scraper, minio, mailpit)..."
Set-Location $RootDir
docker compose up -d postgres redis maps_scraper minio mailpit

# 2. Wait for Postgres (5432) & Redis (6379)
Write-Host "[2/5] Waiting for PostgreSQL (5432) & Redis (6379)..."
for ($i = 0; $i -lt 30; $i++) {
    $pg = (Test-NetConnection -ComputerName 127.0.0.1 -Port 5432 -WarningAction SilentlyContinue).TcpTestSucceeded
    $rd = (Test-NetConnection -ComputerName 127.0.0.1 -Port 6379 -WarningAction SilentlyContinue).TcpTestSucceeded
    if ($pg -and $rd) {
        Write-Host "      PostgreSQL & Redis READY." -ForegroundColor Green
        break
    }
    Start-Sleep -Seconds 2
}

# 3. Start FastAPI Backend
Write-Host "[3/5] Starting FastAPI Backend (port 8000)..."
Start-Process -FilePath $PyExe -ArgumentList "-m uvicorn main:app --host 0.0.0.0 --port 8000" -WorkingDirectory $BackendDir

# 4. Start Celery Worker & Celery Beat
Write-Host "[4/5] Starting Celery Worker & Celery Beat..."
Start-Process -FilePath $PyExe -ArgumentList "-m celery -A app.workers.celery_app.celery_app worker --loglevel=info -P solo" -WorkingDirectory $BackendDir
Start-Process -FilePath $PyExe -ArgumentList "-m celery -A app.workers.celery_app.celery_app beat --loglevel=info" -WorkingDirectory $BackendDir

# 5. Start Frontend Vite Server
Write-Host "[5/5] Starting Frontend Vite Server (port 5173)..."
Start-Process -FilePath "npm.cmd" -ArgumentList "run dev -- --host 0.0.0.0 --port 5173" -WorkingDirectory $FrontendDir

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  ALL SERVICES LAUNCHED!" -ForegroundColor Green
Write-Host "  - Frontend UI : http://127.0.0.1:5173"
Write-Host "  - Backend API : http://127.0.0.1:8000/docs"
Write-Host "  - Mailpit UI  : http://127.0.0.1:8025"
Write-Host "============================================================" -ForegroundColor Green
