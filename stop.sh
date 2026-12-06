#!/usr/bin/env bash
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="$ROOT_DIR/.run_logs"

if [ -f "$LOG_DIR/pids.txt" ]; then
  echo "Stopping Backend, Celery, and Frontend processes..."
  while read -r pid; do
    kill "$pid" >/dev/null 2>&1 || true
  done < "$LOG_DIR/pids.txt"
  rm -f "$LOG_DIR/pids.txt"
fi

echo "Done. (Docker containers left running; run 'docker compose stop' to stop Docker too.)"
