#!/usr/bin/env sh
# Restores a plain-SQL dump (from backup-db.sh) into the target database.
# Requires psql and PGHOST/PGPORT/PGUSER/PGPASSWORD/PGDATABASE in the
# environment, same as the server expects.
set -eu

IN="${1:?usage: restore-db.sh <dump-file>}"

psql -h "$PGHOST" -p "${PGPORT:-5432}" -U "$PGUSER" -d "$PGDATABASE" -f "$IN"
echo "Restored from $IN"
