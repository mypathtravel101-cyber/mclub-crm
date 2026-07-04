#!/bin/bash
# Keep-alive monitor for Express API server
PROJECT_DIR="/home/z/my-project"
API_LOG="$PROJECT_DIR/api.log"
MAX_RESTARTS=500
RESTART_COUNT=0

cleanup() {
  kill $(lsof -ti:3000) 2>/dev/null
  exit 0
}
trap cleanup EXIT INT TERM

cd "$PROJECT_DIR"

while [ $RESTART_COUNT -lt $MAX_RESTARTS ]; do
  if ss -tlnp 2>/dev/null | grep -q ":3000 "; then
    sleep 5
    continue
  fi

  RESTART_COUNT=$((RESTART_COUNT + 1))
  echo "[$(date)] Express restart #$RESTART_COUNT"

  node "$PROJECT_DIR/api-server.cjs" > "$API_LOG" 2>&1 &
  sleep 2

  # Pre-warm: ensure auto-token works
  for i in $(seq 1 3); do
    curl -s -m 3 "http://127.0.0.1:3000/api/health" >/dev/null 2>&1 && break
    sleep 2
  done
  echo "[$(date)] Express ready"
  sleep 5
done