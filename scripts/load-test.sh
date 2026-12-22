#!/usr/bin/env sh
# Starts a separate stack, runs the load test against it and removes it, data included.
set -eu

compose() {
  docker compose -p transcendence-load -f compose.yml -f compose.load.yml "$@"
}

trap 'compose down --volumes >/dev/null 2>&1' EXIT

compose up --build -d --wait
LOAD_BASE_URL=https://localhost:8443 node scripts/load-test.mjs
