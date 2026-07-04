#!/bin/bash
cd /home/z/my-project
while true; do
  npx next dev -p 3000 2>&1 &
  SERVER_PID=$!
  # Keep alive: wait for server to die, then restart
  wait $SERVER_PID 2>/dev/null
  echo "[$(date)] Server died, restarting in 2s..." >> /tmp/server-keepalive.log
  sleep 2
done
