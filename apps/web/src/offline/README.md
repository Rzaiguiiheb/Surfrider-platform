# Offline report storage

This module owns browser-local persistence metadata only. The report payload is
opaque on purpose; import the approved request/payload type from
`@ocean-pulse/shared` at the integration boundary once Issue #6 is frozen.

## Required web-workspace dependencies

- Runtime: `dexie`
- Tests: `vitest`, `fake-indexeddb`, TypeScript and the workspace's existing test setup

Root workspace and lockfile changes are intentionally left to the Issue #4
owner. Coordinate dependency additions before merging this branch.

## Guarantees implemented

- Local report and outbox snapshot are written in one IndexedDB transaction.
- Compound account/report keys isolate the same client ID across accounts.
- Saved payload snapshots are cloned and duplicate IDs cannot overwrite a report.
- Server acknowledgement updates the report and deletes the outbox entry in one
  transaction.
- Retry metadata and interrupted-sync recovery preserve the original payload.
- Terminal failures retain local data and the outbox operation for user review.

## Not implemented in this first slice

The network worker, authentication adapter, API request/response types,
backoff policy, service-worker cache rules and UI are integration work. Do not
cache authenticated API responses or tokens. A browser online event alone is
not proof that the API is reachable.
