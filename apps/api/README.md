# Ocean Pulse API — M1 foundation

This workspace contains the initial Express API foundation. It is intentionally limited to runtime setup, environment validation, Prisma connectivity, health endpoints and focused health tests.

## Prerequisites

- Node.js 24 LTS
- npm 11
- PostgreSQL available locally
- A local environment file based on `.env.example`

## Local setup

From this directory:

```powershell
Copy-Item .env.example .env
npm install
npm run db:generate
npm run dev
```

Update `DATABASE_URL` in `.env` for your local PostgreSQL database before starting the API.

## Endpoints

- `GET /health/live`: process liveness; does not depend on PostgreSQL.
- `GET /health/ready`: bounded PostgreSQL readiness check; returns HTTP 503 when the database is unavailable or the check times out.

## Scripts

- `npm run dev`
- `npm run build`
- `npm run start`
- `npm run typecheck`
- `npm test`
- `npm run db:generate`
- `npm run db:migrate:dev`
- `npm run db:migrate:deploy`

## Integration note

The root npm-workspaces manifest, lockfile, Node/npm pinning and CI remain coordinated with the monorepo foundation owner in Issue #4. Do not independently edit those root files from this workstream.

No report routes, authentication provider, report schema, idempotency behavior or sync logic are included in this foundation PR. Those are handled by the separately tracked M1.2 and M1.3 work.
