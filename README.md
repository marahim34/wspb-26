# Expense Tracker

[![CI](https://github.com/marahim34/wspb-26/actions/workflows/ci.yml/badge.svg)](https://github.com/marahim34/wspb-26/actions/workflows/ci.yml)

Full-stack expense tracker built for the Web Software Production course at TAMK, with a focus on running it like a production service: CI, container builds, health checks, graceful shutdown, backup and restore, and an operations [runbook](RUNBOOK.md).

![Expense Tracker](docs/screenshots/expenses.png)

- `client/` — React + Vite + TypeScript frontend
- `server/` — Node + Express + TypeScript backend (PostgreSQL storage)

Each part is an independent npm project with its own `node_modules`, and its own Biome config for linting/formatting.

## Running

**Server** (http://localhost:3001):

```
cd server
npm install
npm run dev
```

Starts the Express API with `tsx watch`, so it restarts on file changes. Once it's up you should see `Server listening on http://localhost:3001` in the terminal.

```
src/
  app.ts                     # configures the Express app (middleware + routes)
  server.ts                  # entry point: starts listening
  types/expense.ts           # Expense / NewExpense types
  store/expense.ts           # PostgreSQL-backed storage (via src/db/pool.ts)
  routes/expense.ts          # GET/POST/PUT/DELETE handlers, mounted at /api/expenses
```

Storage is PostgreSQL, via the connection pool in `server/src/db/pool.ts`. Connection details (`PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) come entirely from environment variables — set in `compose.yaml` when running inside Compose, or in a local `server/.env` (git-ignored) when running the server standalone with `npm run dev`.

Available endpoints:

| Method | Path                  | Description                    |
| ------ | --------------------- | ------------------------------ |
| GET    | `/health`             | Readiness check — queries the database and returns `503` if it can't be reached |
| GET    | `/api/expenses`       | List all expenses           |
| POST   | `/api/expenses`       | Create an expense           |
| PUT    | `/api/expenses/:id`   | Update an expense           |
| DELETE | `/api/expenses/:id`   | Delete an expense           |
| GET    | `/api/categories`     | List all categories         |
| POST   | `/api/categories`     | Create a category           |
| PUT    | `/api/categories/:id` | Update a category           |
| DELETE | `/api/categories/:id` | Delete a category           |

`POST`/`PUT` on expenses expect a JSON body with `description` (string), `amount` (number), and `date` (ISO string, e.g. `2026-08-01`); on categories, `name` (string). A missing/wrong-typed field returns `400`. Updating or deleting an unknown `id` returns `404`.

The server shuts down gracefully on `SIGTERM`/`SIGINT` — it stops accepting new connections and lets in-flight requests finish before exiting, instead of dropping them mid-response (important for deploys, where the old container gets a `SIGTERM` the moment the new one starts).

You can try it without the client, e.g.:

```
curl http://localhost:3001/api/expenses
```

**Client** (http://localhost:5173):

```
cd client
npm install
npm run dev
```

Starts the Vite dev server with hot reload. The app calls the API directly at `http://localhost:3001`, so the server needs to be running too (see above) — without it you'll see a "Failed to fetch" error in the browser console.

The UI is split by responsibility rather than kept in one file:

```
src/
  types/expense.ts          # Expense / NewExpense types
  api/expenses.ts           # the only place that calls fetch()
  hooks/useExpenses.ts      # owns the expenses state, exposes add/edit/remove
  utils/date.ts             # dd.mm.yyyy <-> ISO date conversion
  utils/currency.ts         # € formatting
  components/
    ExpenseForm.tsx         # add-expense form
    ExpenseList.tsx         # renders one ExpenseListItem per expense
    ExpenseListItem.tsx     # a row; toggles its own view/edit mode
    ExpenseTotal.tsx        # running total
  App.tsx                   # composition root, no fetch/state logic itself
```

## Configuration

Every environment variable either app reads, and where it's set:

| Variable | Used by | Set where | Purpose |
| --- | --- | --- | --- |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | server | `compose.yaml` (dev), `docker-compose.staging.yml` (staging, from CI/CD variables), local `server/.env` (standalone) | Postgres connection, via `server/src/db/pool.ts` |
| `API_URL` | client | `docker-compose.staging.yml` (staging) | Where the running client's API calls go. Injected at **container start**, not build time — see below. |
| `VITE_API_URL` | client | local `client/.env` (optional) | Build-time override of `API_URL`, for local dev only. |

The client never has an API URL compiled into its image. `client/public/config.template.js` is a template; the image's entrypoint script (`client/docker-entrypoint.d/40-runtime-config.sh`) substitutes `$API_URL` into it and writes `config.js`, which `index.html` loads before the app — so the same built image can point at any environment just by changing the `API_URL` variable it's started with, no rebuild. `client/src/api/baseUrl.ts` reads `window.__ENV__.API_URL` first, falling back to `import.meta.env.VITE_API_URL` for local dev.

No secrets are ever stored as files or plain YAML in this repo — `PGPASSWORD` and the staging deploy key are GitLab CI/CD variables (masked + protected), and the VM's container registry login uses the pipeline's automatic `$CI_JOB_TOKEN`, not a stored credential.

## Testing

The server has a full test suite — unit tests for pure logic, and integration tests that drive the real API against a real database.

Tests run against a **separate** database (`app_test_db`), never the development one, so running them can never wipe your real data.

From inside `server/`, with the database running:

```
docker compose up -d db
npm test
```

`npm test` runs the full suite once and exits. `npm run test:watch` re-runs on every save.

## Linting

[Biome](https://biomejs.dev/) handles both linting and formatting — there's no separate Prettier/ESLint setup. `client/` and `server/` each have their own `biome.json`, so they can drift independently as the course progresses; there's no shared/root config to keep in sync.

Run from inside either project:

```
npm run lint      # check formatting, imports, and lint rules
npm run lint:fix  # same, but apply the fixes it can make automatically
```

`lint:fix` won't touch anything it can't fix safely (e.g. an unused variable) — it'll still report those for you to fix by hand.

## How it's built and deployed

The pipeline (`.gitlab-ci.yml`) runs on every push: lint and build (client + server) → integration tests + e2e tests against a real Postgres → security scans (see `security/`) → build and publish versioned images (tagged by both commit SHA and `package.json` version) to the project's Container Registry → deploy to staging.

Deployment only happens on `main`, and only after both images are published (`deploy-staging` uses `needs:` on `publish-server`/`publish-client`). It never builds on the server — `docker-compose.staging.yml` only references `${SERVER_IMAGE}`/`${CLIENT_IMAGE}`, pulling the exact images the pipeline already built and tested. A mirrored copy of the pipeline also runs as a GitHub Actions workflow (`.github/workflows/ci.yml`) covering lint, build, and the Postgres-backed server tests, as a bonus exercise in translating the same CI model to a second platform.

## Operations

See [`RUNBOOK.md`](./RUNBOOK.md) for concrete "when X happens, do Y" procedures — app down, database down, rolling back a bad deploy, and restoring from backup. The restore procedure there has actually been tested (source DB → `scripts/backup-db.sh` → fresh empty DB → `scripts/restore-db.sh` → data verified identical), not just written down.

## Pipeline critique

| Question | Where we stand | Decision |
| --- | --- | --- |
| **Does it stay up?** | All three staging services (`server`, `client`, `db`) now have `restart: unless-stopped`. Verified the policy is set correctly on each container; could not demonstrate the actual restart firing in local Docker Desktop testing (a trivial throwaway container reproduced the same non-restart behavior on `docker kill`, pointing to an environment quirk, not a config bug) — expected to behave normally on the real Linux VM. | Fixed, with a noted gap in local verification. |
| **Does it know when it's broken?** | `server` has `/health` (checks real DB connectivity, not just "process alive"); `client` and `db` have Docker healthchecks. Confirmed all three report `(healthy)` in `docker compose ps`. | Fixed and verified. |
| **Does it fail gracefully?** | `server.ts` now handles `SIGTERM`/`SIGINT`: stops accepting new connections, lets in-flight requests finish, then exits — confirmed via logs (`"Shutting down gracefully..."`) on a real `docker compose stop`. | Fixed and verified. |
| **Does it survive one thing dying?** | No — single Postgres container, single VM. Named explicitly below rather than fixed. | Accepted as debt (see register). |
| **Can you get your data back?** | `scripts/backup-db.sh` / `scripts/restore-db.sh` exist, and the restore path was actually tested end-to-end (see `RUNBOOK.md`) — backed up a live database, restored into an empty one, verified row counts and content matched. No schedule runs the backup automatically yet. | Partially fixed: restore path proven; automation still debt. |

## Known limitations

- **Single Postgres instance, single VM.** Staging runs server, client, and database as three containers on one host. If that VM goes down, the whole stack goes down — there's no failover for either the database or the host itself. Acceptable for a course project's staging environment; not acceptable for real users without at minimum a managed/replicated database.
- **No automated backup schedule.** `scripts/backup-db.sh` exists and its restore path has been tested manually, but nothing runs it on a schedule yet — a backup only exists if someone remembers to take one.
- **No metrics/alerting.** `/health` reports database reachability on request, but nothing watches it continuously or pages anyone if it starts failing. (This is explicitly next lesson's subject — observability.)
- **Client/server images still carry some OS-level risk.** Trivy found 0 HIGH/CRITICAL vulnerabilities in both images after the fixes in `security/`, but that's a point-in-time result — new CVEs in the Alpine base image appear over time and nothing currently re-scans on a schedule, only on each pipeline run.

## Technical debt register

| Item | Why it's acceptable for now | Risk if it comes due | Revisit when |
| --- | --- | --- | --- |
| Single Postgres instance (no replication/failover) | Course project, staging only, no real users or SLA | Total data-layer outage until the VM/container is manually recovered | Before any real user traffic, or when the capstone requires higher availability |
| Single staging VM (server + client + db co-located) | Same as above — cost/complexity not justified at this scale | Any VM-level failure (reboot, disk, network) takes down everything at once | Same trigger as above |
| No automated backup schedule (manual `scripts/backup-db.sh` only) | Restore path is tested and working; data volume is currently just seed/demo data | Data loss between the last manual backup and an incident | Before carrying any data a real user would be upset to lose |
| 10 Semgrep findings for unpinned GitHub Actions tags (`actions/checkout@v4` etc.) | Supply-chain risk from mutable tags is real but low-likelihood for a course bonus workflow with no secrets of consequence | A compromised action tag could run arbitrary code in CI | Before this workflow handles real secrets or runs on a repo with production deploy credentials |
| No continuous observability (metrics/alerting beyond `/health` on request) | Out of scope until the observability lesson | Problems are discovered by a user complaining, not by monitoring | Immediately — this is next lesson's subject |

## Freeze decision

**Not ready for real users yet — and here is exactly what we are knowingly carrying:** a single point of failure at both the database and VM level (acceptable only because this is a course staging environment with no real traffic or data at stake), a backup procedure that is tested but not automated (acceptable because the current data has no real value to lose), and no continuous observability (acceptable because it is explicitly the subject of the next lesson, not something skipped). Everything in this list is a named, deliberate decision, not an unknown — which is what this lesson asked for, whether the final answer is "ready" or not.
