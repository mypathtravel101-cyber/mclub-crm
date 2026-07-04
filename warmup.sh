#!/bin/bash
# Wait for server to be ready
for i in $(seq 1 60); do
  if curl -s --max-time 2 http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    echo "Server ready at attempt $i"
    break
  fi
  sleep 1
done

# Login to get a token
TOKEN=$(curl -s --max-time 10 -X POST http://127.0.0.1:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@mclub.com","password":"demo123"}' | node -e "process.stdin.on('data',d=>{try{process.stdout.write(JSON.parse(d).token)}catch(e){}})" 2>/dev/null)

if [ -z "$TOKEN" ]; then
  echo "Failed to get token"
  exit 1
fi

echo "Got token, warming up routes..."

# Warm up each API route with a small delay between them
for route in /api/dashboard /api/products /api/events /api/customers /api/orders /api/commissions /api/users /api/notices /api/notifications; do
  echo "Warming: $route"
  curl -s --max-time 15 "$route" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1
  sleep 2
done

echo "Warmup complete"
