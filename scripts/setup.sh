#!/usr/bin/env bash
# First-time setup for macOS and Linux. Usage (from the repository root): bash scripts/setup.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

copy_env() {
  local dir="$1" target="$2"
  if [ ! -f "$ROOT/$dir/$target" ]; then
    cp "$ROOT/$dir/.env.example" "$ROOT/$dir/$target"
    echo "Created $dir/$target from .env.example. Edit it before starting the app."
  fi
}

copy_env backend .env
copy_env frontend .env.local

echo "Installing backend dependencies..."
npm --prefix "$ROOT/backend" install
echo "Installing frontend dependencies..."
npm --prefix "$ROOT/frontend" install

cat <<'NEXT'

Next steps:
  1. Set DATABASE_URL and JWT_SECRET in backend/.env
  2. npm --prefix backend run prisma:deploy
  3. npm --prefix backend run prisma:seed
  4. npm --prefix backend run start:dev    (API on http://localhost:4000)
  5. npm --prefix frontend run dev         (web app on http://localhost:3000)
NEXT
