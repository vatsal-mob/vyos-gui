#!/usr/bin/env bash
# Exercise the two locally built images without router access or production data.
set -euo pipefail
name="vyos-smoke-$$"
docker network create "$name" >/dev/null
cleanup() {
  docker rm -f "$name-web" "$name-api" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null
}
trap cleanup EXIT
docker run -d --name "$name-api" --network "$name" --network-alias backend \
  -p 127.0.0.1::8000 -e SECRET_KEY="$(openssl rand -hex 32)" \
  -e GUI_PASSWORD_HASH=disabled -e VYOS_HOST=127.0.0.1 -e HISTORY_ENABLED=false \
  "${1:?backend image}" >/dev/null
docker run -d --name "$name-web" --network "$name" \
  -p 127.0.0.1::3000 "${2:?frontend image}" >/dev/null
api="http://$(docker port "$name-api" 8000)"
web="http://$(docker port "$name-web" 3000)"
curl -fsS --retry 20 --retry-all-errors --retry-delay 1 "$api/readyz" | grep -q ready
curl -fsS "$api/healthz" | grep -q ok
curl -fsS --retry 10 --retry-all-errors --retry-delay 1 "$web/login" | grep -q 'id="root"'
test "$(curl -sS -o /dev/null -w '%{http_code}' "$web/api/audit/export")" = 401
echo "Deployment smoke checks passed"
