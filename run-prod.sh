#!/bin/bash
cd /home/z/my-project
while true; do
  NODE_OPTIONS="--max-old-space-size=2048" npx next start -p 3000 -H 0.0.0.0 2>&1
  echo "[$(date)] Server exited, restarting in 2s..."
  sleep 2
done
