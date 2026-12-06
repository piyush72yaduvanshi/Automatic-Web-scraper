#!/usr/bin/env bash
# ==============================================================================
# One-Command Complete Project Launcher (Git Bash / WSL / Linux / macOS)
# Usage: ./start.sh
# ==============================================================================
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
LOG_DIR="$ROOT_DIR/.run_logs"
mkdir -p "$LOG_DIR"

echo "============================================================"
echo "  AI Sales & CRM Platform — Starting All Services"
echo "============================================================"

# 1. Start Docker Infrastructure (PostgreSQL, Redis, Maps Scraper, MinIO, Mailpit)
echo "[1/5] Starting Docker infrastructure containers..."
cd "$ROOT_DIR"
docker compose up -d postgres redis maps_scraper minio mailpit

# 2. Wait for PostgreSQL (5432) & Redis (6379) before launching Python workers
echo "[2/5] Waiting for PostgreSQL (5432) & Redis (6379)..."
for i in $(seq 1 30); do
  if (echo > /dev/tcp/127.0.0.1/5432) >/dev/null 2>&1 && (echo > /dev/tcp/127.0.0.1/6379) >/dev/null 2>&1; then
    echo "      PostgreSQL & Redis are READY."
    break
  fi
  sleep 2
done

# Pick Python binary (Windows venv or Unix venv)
if [ -f "$BACKEND_DIR/venv/Scripts/python.exe" ]; then
  PY_BIN="$BACKEND_DIR/venv/Scripts/python.exe"
elif [ -f "$BACKEND_DIR/venv/bin/python" ]; then
  PY_BIN="$BACKEND_DIR/venv/bin/python"
else
  PY_BIN="python"
fi

# Clean up stale background PIDs if re-running
if [ -f "$LOG_DIR/pids.txt" ]; then
  while read -r pid; do
    kill "$pid" >/dev/null 2>&1 || true
  done < "$LOG_DIR/pids.txt"
  rm -f "$LOG_DIR/pids.txt"
fi

# 3. Start FastAPI Backend
echo "[3/5] Starting FastAPI Backend (port 8000)..."
cd "$BACKEND_DIR"
"$PY_BIN" -m uvicorn main:app --host 0.0.0.0 --port 8000 > "$LOG_DIR/backend.log" 2>&1 &
echo $! >> "$LOG_DIR/pids.txt"

# 4. Start Celery Worker (solo pool) & Celery Beat
echo "[4/5] Starting Celery Worker & Celery Beat Scheduler..."
"$PY_BIN" -m celery -A app.workers.celery_app.celery_app worker --loglevel=info -P solo > "$LOG_DIR/celery_worker.log" 2>&1 &
echo $! >> "$LOG_DIR/pids.txt"

"$PY_BIN" -m celery -A app.workers.celery_app.celery_app beat --loglevel=info > "$LOG_DIR/celery_beat.log" 2>&1 &
echo $! >> "$LOG_DIR/pids.txt"

# 5. Start Frontend Vite Dev Server
echo "[5/5] Starting Frontend Vite Server (port 5173)..."
cd "$FRONTEND_DIR"
npm run dev -- --host 0.0.0.0 --port 5173 > "$LOG_DIR/frontend.log" 2>&1 &
echo $! >> "$LOG_DIR/pids.txt"

sleep 5
echo ""
echo "============================================================"
echo "  ALL SERVICES LAUNCHED!"
echo "  - Frontend UI : http://127.0.0.1:5173"
echo "  - Backend API : http://127.0.0.1:8000/docs"
echo "  - Mailpit UI  : http://127.0.0.1:8025"
echo "  - MinIO UI    : http://127.0.0.1:9001"
echo "  Logs saved in : $LOG_DIR"
echo "  To stop all   : ./stop.sh"
echo "============================================================"
