#!/usr/bin/env sh
# Dumps the database to a plain-SQL file. Requires pg_dump (the VM already
# has postgresql-client installed — see README) and PGHOST/PGPORT/PGUSER/
# PGPASSWORD/PGDATABASE in the environment, same as the server expects.
set -eu

TIMESTAMP=$(date +%Y%m%d-%H%M%S)
OUT="${1:-backup-${TIMESTAMP}.sql}"

pg_dump -h "$PGHOST" -p "${PGPORT:-5432}" -U "$PGUSER" -d "$PGDATABASE" -F p > "$OUT"
echo "Backup written to $OUT"
