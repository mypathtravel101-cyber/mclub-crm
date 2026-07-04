#!/bin/bash
cd /home/z/my-project/.next/standalone

while true; do
  echo "[$(date)] Starting server..."
  NODE_OPTIONS="--max-old-space-size=1200" node server.js -p 3000 -H 0.0.0.0 2>&1
  EXIT_CODE=$?
  echo "[$(date)] Server exited with code $EXIT_CODE, restarting in 3s..."
  sleep 3
done
