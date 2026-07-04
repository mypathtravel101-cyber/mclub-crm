#!/bin/bash
PROJECT_DIR="/home/z/my-project"
LOG_FILE="$PROJECT_DIR/dev.log"
MAX_RESTARTS=200
RESTART_COUNT=0

cleanup() {
  kill $(lsof -ti:3000) 2>/dev/null
  exit 0
}
trap cleanup EXIT INT TERM

cd "$PROJECT_DIR"

while [ $RESTART_COUNT -lt $MAX_RESTARTS ]; do
  # Check health every 30 seconds (to avoid overloading the server)
  HEALTHY=false
  if ss -tlnp | grep -q ":3000 "; then
    RESPONSE=$(curl -s -m 3 "http://127.0.0.1:3000/api/health" 2>/dev/null)
    if echo "$RESPONSE" | rg -q '"ok"'; then
      HEALTHY=true
    fi
  fi

  if [ "$HEALTHY" = true ]; then
    sleep 30
    continue
  fi

  RESTART_COUNT=$((RESTART_COUNT + 1))
  echo "[$(date)] Restart #$RESTART_COUNT"

  kill $(lsof -ti:3000) 2>/dev/null
  sleep 3

  npx next dev -p 3000 > "$LOG_FILE" 2>&1 &
  echo "[$(date)] Started"

  for i in $(seq 1 30); do
    ss -tlnp | grep -q ":3000 " && break
    sleep 1
  done
  sleep 3

  # Pre-warm all routes with generous delays
  echo "[$(date)] Pre-warming..."
  curl -s -m 30 "http://127.0.0.1:3000/" >/dev/null 2>&1 && echo "  / OK"
  sleep 3
  curl -s -m 15 "http://127.0.0.1:3000/api/auth/auto-token" >/dev/null 2>&1 && echo "  auto-token OK"
  sleep 2
  curl -s -m 15 "http://127.0.0.1:3000/api/health" >/dev/null 2>&1 && echo "  health OK"
  sleep 2
  
  # Get token for authenticated routes
  TOKEN=$(curl -s -m 10 "http://127.0.0.1:3000/api/auth/auto-token" 2>/dev/null | python3 -c "import sys,json;print(json.load(sys.stdin)['token'])" 2>/dev/null)
  if [ -n "$TOKEN" ]; then
    curl -s -m 15 "http://127.0.0.1:3000/api/dashboard" -H "Authorization: Bearer $TOKEN" >/dev/null 2>&1 && echo "  dashboard OK"
    sleep 2
    curl -s -m 15 "http://127.0.0.1:3000/api/products?limit=100" -H "Authorization: Bearer $TOKEN" >/dev/null 2>&1 && echo "  products OK"
    sleep 2
    curl -s -m 15 "http://127.0.0.1:3000/api/events" -H "Authorization: Bearer $TOKEN" >/dev/null 2>&1 && echo "  events OK"
    sleep 2
  fi
  
  echo "[$(date)] Pre-warming done. Server ready."
  # Don't do health check immediately - give the server a break
  sleep 30
done
