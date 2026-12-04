# Offline report storage and synchronization

This module owns browser-local report/outbox persistence and foreground delivery.
The payload remains an opaque object at the persistence boundary until the
approved request/response contract in Issue #6 is frozen.

## Storage guarantees

- Report and outbox snapshots are written in one IndexedDB transaction.
- Compound account/report keys isolate the same client ID across accounts.
- Payload snapshots are cloned; duplicate IDs cannot overwrite a report.
- Server acknowledgement marks the report synced and removes its outbox row
  atomically.
- Retry metadata and interrupted-sync recovery preserve the original payload.
- Terminal failures retain local data and the outbox operation for user review.
- Pending-only IndexedDB claims prevent two tabs from sending the same item.
- A two-minute stale-claim lease prevents one active tab's request being reset
  by another tab's startup recovery; the foreground controller schedules a
  wake-up at the lease expiry so interrupted work is not left stuck.

## Foreground synchronization

- The session adapter supplies a verified account ID and current access token;
  tokens are never persisted in IndexedDB.
- Each report is sent independently to POST /api/reports with the same
  clientReportId in the body and Idempotency-Key header.
- 200/201 acknowledgements are accepted only when the server returns the
  matching clientReportId and a server ID.
- Network errors, 408, 429 and 5xx retain the operation with bounded
  exponential backoff and jitter. 401 pauses the run. Validation and conflict
  responses remain locally available for user attention.
- A lost acknowledgement retries the same key. The backend must enforce
  idempotency for one database effect.
- Triggers are app startup, reconnect, visible-tab and explicit manual calls;
  the foreground controller also schedules due retries while the page remains
  active. No Background Sync guarantee is assumed; a closed app cannot run this worker.

## PWA cache policy

The service worker caches the app shell and same-origin Vite build assets only.
It bypasses API, health, authentication and admin routes, and any request with
an Authorization header. Authenticated data and tokens are never cached.
Offline first-visit/login still requires a prior successful online app load.

The badge checks actual app reachability. On localhost and common LAN
addresses, it also uses an uncached server response from /health/internet:
the server makes a short, shared HTTPS check to the public Open-Meteo site
(no coordinates, account data, API key, or weather request are sent by that
probe). Hosted builds continue to check /health/live. Reload the app once
online after an update so the new service worker can install before going
offline.

## Integration dependencies

- Issue #6 must freeze the shared request/response and auth adapter contracts.
- Issue #7 must provide POST /api/reports and server-side idempotency.
- The root workspace, package lockfile and dependency versions remain owned by
  the Issue #4 integration owner. No new package dependency is required here.
