# Multi-service Task Manager

A small to-do app built the way production systems are built: separate services,
a real database, a cache, health checks and 12-factor configuration. The app is
deliberately simple so your time goes into **Docker, Kubernetes and CI/CD**.

```
 Browser
    |
    v
 Frontend  (React + Vite)       :5173 in dev  -> static files in production
    |   /api/*  (relative URLs, proxied in dev, Ingress/nginx later)
    v
 REST API  (Node 22 + Express)  :3000
    |-------------------\
    v                    v
 PostgreSQL :5432      Redis :6379
 (source of truth)     (read cache, optional)
```

## Project layout

```
task-manager/
├── backend/
│   ├── src/
│   │   ├── server.js            entry point: wiring, listen, graceful shutdown
│   │   ├── app.js               builds the Express app (no side effects, testable)
│   │   ├── config.js            ALL environment variables, in one place
│   │   ├── db.js                PostgreSQL connection pool
│   │   ├── cache.js             Redis client (fails soft: DB is the fallback)
│   │   ├── taskRepository.js    all SQL lives here
│   │   ├── migrate.js           one-off schema migration runner
│   │   ├── migrations/          numbered .sql files
│   │   ├── routes/              tasks.js, health.js
│   │   └── middleware/          requestLogger.js, errorHandler.js
│   ├── tests/                   unit tests with in-memory fakes (no DB needed)
│   └── .env.example
└── frontend/
    ├── src/                     App.jsx, api.js, components/, styles.css
    ├── vite.config.js           dev proxy: /api -> http://localhost:3000
    └── index.html
```

## Run it locally (no Docker needed)

You need **Node 22+**, **PostgreSQL 14+** and **Redis 6+** running on their default ports.

| OS | Install |
|---|---|
| macOS | `brew install node postgresql@16 redis` then `brew services start postgresql@16 redis` |
| Ubuntu / WSL2 | `sudo apt install postgresql redis-server` then `sudo service postgresql start && sudo service redis-server start` |
| Windows | Node and PostgreSQL have normal installers. Redis has no official Windows build, so run it inside WSL2 (Ubuntu) and it is reachable on `localhost:6379` |

**1. Create the database user and database (once):**

```bash
sudo -u postgres psql -c "CREATE USER taskuser WITH PASSWORD 'taskpass';"
sudo -u postgres psql -c "CREATE DATABASE taskmanager OWNER taskuser;"
```
(On macOS/Windows, run the same two SQL statements in `psql` as your admin user.)

**2. Start the API:**

```bash
cd backend
cp .env.example .env      # on Windows: copy .env.example .env
npm install
npm run migrate           # creates the tasks table
npm run dev               # http://localhost:3000, restarts on file changes
```

**3. Start the frontend (second terminal):**

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```

**4. Run the tests:**

```bash
cd backend && npm test
```

## API

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/api/tasks` | | `200` list, newest first. Header `X-Cache: HIT` (Redis) or `MISS` (PostgreSQL) |
| POST | `/api/tasks` | `{"title": "..."}` | `201` the new task |
| PATCH | `/api/tasks/:id` | `{"title"?, "done"?}` | `200` the updated task, `404` if missing |
| DELETE | `/api/tasks/:id` | | `204`, `404` if missing |
| GET | `/health/live` | | `200` if the process is alive |
| GET | `/health/ready` | | `200` if PostgreSQL is reachable, else `503` (also reports Redis) |

Errors are always JSON: `{"error": "message"}`.

```bash
curl -i localhost:3000/api/tasks                      # X-Cache: MISS
curl -i localhost:3000/api/tasks                      # X-Cache: HIT
curl -X POST localhost:3000/api/tasks -H 'Content-Type: application/json' -d '{"title":"Learn K8s"}'
curl localhost:3000/health/ready
```

## Design decisions (the "why")

- **Relative `/api` URLs in the frontend.** One built frontend works everywhere; only the proxy or Ingress differs. No CORS, no per-environment rebuild.
- **Cache-aside with invalidation.** Reads check Redis first; any write deletes the cached list. A 60 s TTL is the safety net.
- **Redis is optional.** If it is down the API still works from PostgreSQL. Try it: stop Redis and watch `X-Cache` stay `MISS` while the API keeps answering.
- **Liveness vs readiness.** Liveness never checks dependencies (restarting the API cannot fix a broken database). Readiness checks PostgreSQL only.
- **Migrations are a separate command**, not part of server startup, so several replicas never change the schema at once.
- **Graceful shutdown on SIGTERM**, which is what Docker and Kubernetes send when stopping a container.
- **Config only from environment variables**, and the DB password is its own variable so it can become a Kubernetes Secret.
- **JSON logs on stdout**, ready for `docker logs` / `kubectl logs`.

## Handoff notes for your next phases

**Facts you'll need for the Dockerfiles**

| | Backend | Frontend |
|---|---|---|
| Base image idea | `node:22-alpine` | build with `node:22-alpine`, serve with `nginx:alpine` |
| Install | `npm ci --omit=dev` | `npm ci` then `npm run build` (output: `dist/`) |
| Start command | `node src/server.js` (use this, not `npm start`, so SIGTERM reaches Node) | nginx serves `dist/` |
| Port | `3000` | `80` (nginx) |
| Needs at runtime | env vars below, `src/migrations/` | nginx must proxy `/api` to the API (Compose) unless an Ingress does it (K8s) |

**Environment variables (backend)**

| Variable | Default | Goes in (K8s later) |
|---|---|---|
| `PORT` | `3000` | ConfigMap |
| `NODE_ENV` | `development` | ConfigMap (set `production`) |
| `DB_HOST` | `localhost` | ConfigMap (the Postgres Service name) |
| `DB_PORT` | `5432` | ConfigMap |
| `DB_NAME` | `taskmanager` | ConfigMap |
| `DB_USER` | `taskuser` | ConfigMap |
| `DB_PASSWORD` | `taskpass` (dev only; required when `NODE_ENV=production`) | **Secret** |
| `REDIS_URL` | `redis://localhost:6379` | ConfigMap (the Redis Service name) |
| `CACHE_TTL_SECONDS` | `60` | ConfigMap |
| `CORS_ORIGIN` | empty | usually leave empty |

**For Kubernetes**
- Probes: `livenessProbe` -> `GET /health/live`, `readinessProbe` -> `GET /health/ready`, both on port 3000.
- Run `node src/migrate.js` once per release, as a Job or init container, before the API pods start.
- Postgres needs a PersistentVolume; Redis can be ephemeral because it is only a cache.
- Route `/api` to the API Service and `/` to the frontend Service in the Ingress.

**For CI/CD**
- Backend: `cd backend && npm ci && npm test` (no database needed).
- Frontend: `cd frontend && npm ci && npm run build` (a build failure is a useful CI signal).
- Tag images with the commit SHA, not just `latest`.

## Ideas to extend it

- Add ESLint and a frontend test (Vitest) as extra CI stages.
- Add a `/metrics` endpoint (prom-client) for the Prometheus and Grafana stretch goal.
- Add a due date or priority to tasks: write `002_add_due_date.sql` and watch the migration runner apply it.
