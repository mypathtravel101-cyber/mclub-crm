#!/bin/bash
# Persistent server startup script for MCLUB CRM
# Keeps the Next.js dev server running

cd /home/z/my-project

# Kill any existing instances
pkill -f "next dev" 2>/dev/null || true
sleep 1

# Start the dev server in background with auto-restart
while true; do
  echo "[$(date)] Starting Next.js dev server..."
  npx next dev -p 3000 >> /tmp/next-server.log 2>&1
  echo "[$(date)] Server exited, restarting in 3s..."
  sleep 3
done &

# Disown so it persists
disown %1 2>/dev/null || true
echo "Server watcher started"