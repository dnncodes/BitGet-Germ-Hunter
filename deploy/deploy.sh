#!/usr/bin/env bash
# Deploy the current main branch on the server. Run from /opt/germ-hunter/app.
# Fails fast: the release is only considered live once the public health check passes.
set -euo pipefail

APP_DIR=/opt/germ-hunter/app
ENV_FILE="$APP_DIR/.env.production"
cd "$APP_DIR"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE. Copy .env.production.example there and fill in the values." >&2
  exit 1
fi

DOMAIN=$(grep '^DOMAIN=' "$ENV_FILE" | cut -d= -f2-)

git fetch --prune origin
git checkout main
git pull --ff-only origin main

docker compose --env-file "$ENV_FILE" up -d --build --remove-orphans
docker compose --env-file "$ENV_FILE" ps

# Wait for Caddy to obtain/serve the certificate and for the app to answer.
for attempt in $(seq 1 20); do
  if curl --fail --silent --show-error "https://$DOMAIN/healthz" >/dev/null; then
    echo "Deploy healthy: https://$DOMAIN"
    exit 0
  fi
  sleep 3
done

echo "Health check failed for https://$DOMAIN. Check: docker compose --env-file $ENV_FILE logs --tail=100 app caddy" >&2
exit 1
