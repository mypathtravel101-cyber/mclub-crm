#!/bin/bash
cd /home/z/my-project
echo "[$(date)] Starting MCLUB CRM server..." >> /home/z/my-project/min-api.log
while true; do
  NODE_OPTIONS="--max-old-space-size=256" node /home/z/my-project/min-api-server.cjs >> /home/z/my-project/min-api.log 2>&1
  echo "[$(date)] Restarting..." >> /home/z/my-project/min-api.log
done
