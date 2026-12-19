#!/usr/bin/env bash
# Nightly PostgreSQL backup (custom format). Keeps 14 days. Schedule with cron as root:
#   0 3 * * * /opt/germ-hunter/app/deploy/backup-db.sh >> /opt/germ-hunter/backups/backup.log 2>&1
set -euo pipefail

APP_DIR=/opt/germ-hunter/app
BACKUP_DIR=/opt/germ-hunter/backups
ENV_FILE="$APP_DIR/.env.production"

cd "$APP_DIR"
POSTGRES_USER=$(grep '^POSTGRES_USER=' "$ENV_FILE" | cut -d= -f2-)
POSTGRES_DB=$(grep '^POSTGRES_DB=' "$ENV_FILE" | cut -d= -f2-)

mkdir -p "$BACKUP_DIR"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
OUT="$BACKUP_DIR/germhunter-$STAMP.dump"

docker compose --env-file "$ENV_FILE" exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom > "$OUT"

chmod 600 "$OUT"
find "$BACKUP_DIR" -name 'germhunter-*.dump' -mtime +14 -delete
echo "[$STAMP] backup written: $OUT"
