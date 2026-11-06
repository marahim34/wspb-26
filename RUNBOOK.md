# Runbook

Concrete procedures for the staging environment. Written from what was
actually tested while hardening this project (Lesson 8), not from assumption.

## App down (server or client container not responding)

1. SSH to the VM and check status: `docker compose -f stage_stack/docker-compose.staging.yml ps`.
   A service missing `(healthy)` next to it is the broken one.
2. Check its logs: `docker compose -f stage_stack/docker-compose.staging.yml logs server` (or `client`).
3. If it crashed, `restart: unless-stopped` should already have brought it back — confirm with `docker inspect <container> --format '{{.RestartCount}}'`.
4. If it's up but unhealthy (e.g. `/health` returning `503`), the database is probably the real problem — see "Database down" below.
5. If none of the above explains it, redeploy the last known-good commit: re-run the `deploy-staging` job for the last green pipeline on `main` in GitLab's CI/CD → Pipelines view.

## Database down

1. Check the `db` container specifically: `docker compose -f stage_stack/docker-compose.staging.yml ps db`.
2. If it exited, check `docker compose -f stage_stack/docker-compose.staging.yml logs db` for the reason (out of disk is the most likely one on a small VM — check with `df -h`).
3. `restart: unless-stopped` should bring a crashed container back on its own with its data intact (the volume `staging_db_data` persists across container restarts).
4. If the container is fine but data looks wrong or missing, stop — do not try to fix it live. Follow "Restore from backup" below instead.

## Rolling back a bad deploy

Every deployed image is tagged with the exact commit SHA that built it (`$CI_COMMIT_SHORT_SHA`), so rolling back means re-deploying a known-good tag, not reverting code and waiting for a new pipeline.

1. Find the last good SHA: GitLab → Container Registry, or `git log --oneline main` for the commit before the bad one.
2. On the VM, edit `stage_stack/.env` and set `SERVER_IMAGE`/`CLIENT_IMAGE` to that SHA's tag instead of the current one.
3. `docker compose -f stage_stack/docker-compose.staging.yml pull && docker compose -f stage_stack/docker-compose.staging.yml up -d`.
4. Confirm `/health` and the app itself work before considering it resolved.
5. Separately, revert or fix the bad commit on `main` so the *next* automatic deploy doesn't immediately undo the rollback.

## Restore from backup

This procedure has actually been run and verified (not just written down): a source database with seed data plus one extra test row was backed up, restored into a completely empty database, and the row count and contents were confirmed identical afterward.

1. Take (or locate) a backup:
   ```
   PGHOST=<db host> PGPORT=5432 PGUSER=<user> PGPASSWORD=<password> PGDATABASE=<db> \
     sh scripts/backup-db.sh backup-$(date +%Y%m%d).sql
   ```
2. On the target (a fresh database, or one being recovered), restore it:
   ```
   PGHOST=<db host> PGPORT=5432 PGUSER=<user> PGPASSWORD=<password> PGDATABASE=<db> \
     sh scripts/restore-db.sh backup-20261105.sql
   ```
3. Verify row counts on the critical tables match what you expect before pointing the app at it:
   ```
   psql ... -c "SELECT count(*) FROM expenses;" -c "SELECT count(*) FROM categories;"
   ```
4. Both `pg_dump`/`psql` need to be available wherever this runs. The VM already has `postgresql-client` installed (the CI pipeline installs it too, for loading the schema into the test database) — if running from a machine without it, use a throwaway `postgres:16` container on the same network instead, which is exactly how this procedure was tested locally.

**Known gap**: nothing runs step 1 on a schedule yet — see the technical debt register in the README. A backup only exists today if someone runs this by hand first.
