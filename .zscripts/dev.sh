#!/bin/bash

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$PROJECT_DIR"

log_step_start() {
    local step_name="$1"
    echo "=========================================="
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Starting: $step_name"
    echo "=========================================="
    export STEP_START_TIME
    STEP_START_TIME=$(date +%s)
}

log_step_end() {
    local step_name="${1:-Unknown step}"
    local end_time
    end_time=$(date +%s)
    local duration=$((end_time - STEP_START_TIME))
    echo "=========================================="
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] Completed: $step_name"
    echo "[LOG] Step: $step_name | Duration: ${duration}s"
    echo "=========================================="
    echo ""
}

log_step_start "bun install"
echo "[BUN] Installing dependencies..."
bun install
log_step_end "bun install"

log_step_start "Database setup"
echo "[BUN] Setting up database..."

# Ensure the persistent db directory exists
mkdir -p /home/z/my-project/db

# Ensure .env points to the persistent database location
# start.sh sets DATABASE_URL=file:/home/z/my-project/db/custom.db
# but we must ensure it's correct if dev.sh runs outside start.sh
if ! grep -q "DATABASE_URL=file:/home/z/my-project/db/custom.db" /home/z/my-project/.env 2>/dev/null; then
    echo "DATABASE_URL=file:/home/z/my-project/db/custom.db" > /home/z/my-project/.env
    echo "JWT_SECRET=mclub-crm-sandbox-secret-key" >> /home/z/my-project/.env
    echo "[BUN] Fixed .env to use persistent database"
fi

# Use timeout to prevent db:push from hanging forever
timeout 30s bun run db:push 2>&1 || echo "[BUN] db:push skipped or timed out (DB may already exist)"

# Ensure seed data exists by checking product count
PRODUCT_COUNT=$(node -e "const {PrismaClient}=require('@prisma/client');new PrismaClient().product.count({where:{parentId:null}}).then(c=>console.log(c)).catch(()=>console.log(0))" 2>/dev/null)
if [ "$PRODUCT_COUNT" = "0" ] || [ -z "$PRODUCT_COUNT" ]; then
    echo "[BUN] No products found, running seed..."
    node scripts/run-seed.js 2>&1 || echo "[BUN] Seed had issues, continuing..."
else
    echo "[BUN] Database has $PRODUCT_COUNT parent products, skipping seed."
fi
log_step_end "Database setup"

log_step_start "Starting Next.js dev server"
echo "[BUN] Starting development server..."
# Start dev server directly, do NOT trap exit
exec bun run dev