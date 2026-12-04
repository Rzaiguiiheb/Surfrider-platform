# Getlink / Eurotunnel offline journey — test protocol

## Scope from the official SurfQuest brief

The brief requires a **Prepare my crossing** flow that preloads the app shell,
favorite spots, selected equipment cards and family cards. During loss of
connectivity, the app must use local data. IndexedDB stores favorites, selected
content and quiz progress; Cache API stores static assets; a local queue retains
Data Detective decisions. On reconnect, decisions are synchronized and the UI
offers forecast refresh.

The brief does **not** specify a 35-minute duration. Issue #9 adds a stricter
team acceptance run: a real 35-minute offline period, two reloads, reconnect
and reconciliation. Do not describe that duration as an official challenge
requirement.

## Preparation

1. Use a clean browser profile and the production-like PWA build.
2. Sign in while online and open the app at least once so the service worker
   controls the page.
3. Select favorite spots, equipment cards and family cards.
4. Trigger **Prepare my crossing**. Record the pack timestamp, selected item
   counts and cached asset count. The UI must show incomplete preparation if
   any required asset failed to cache.
5. Confirm that forecast/API responses and authenticated/admin data are not
   included in the static cache.

## Reconnect integration

Wire the connectivity monitor's offline-to-online callback to:
- run the Data Detective decision sender with the active verified session;
- invoke the M1.4 pollution-report sync controller;
- show a **Refresh forecasts** prompt without automatically replacing cached data.

The decision sender must use the stable `decisionId` as its idempotency key. The
server route is intentionally injected rather than guessed because it is not yet
part of the shared API contract. Local `accountId` must be the verified session
subject; access tokens are not stored in the travel database.

## Real 35-minute run

Record the browser, OS/device, app build/commit, start time and end time.

1. Disable network access and record T+00. Confirm the offline indicator changes.
2. Open every preloaded favorite spot, equipment card and family card. No
   network request should be required for these saved items.
3. Save quiz progress and queue a Data Detective decision while offline.
4. At approximately T+10, reload the page once while still offline. Confirm the
   app shell, selected content and quiz progress remain available.
5. At approximately T+25, reload a second time while still offline. Confirm
   the pending decision remains queued and no local record is lost.
6. Keep the network disabled until at least T+35. Record the actual elapsed
   time; do not substitute an accelerated run for this result.
7. Reconnect. Confirm the pending decision is sent through the approved API
   adapter and is acknowledged once. Confirm the existing pollution-report
   outbox also reconciles through the M1.4 sync worker.
8. Show a **Refresh forecasts** prompt. Refresh only after the user chooses it;
   do not silently present stale forecasts as live.

## Evidence to record

- Preparation timestamp and counts of spots, equipment cards, family cards and
  static assets.
- Offline start/end timestamps and elapsed duration.
- Results after reload #1 and reload #2.
- Number of queued decisions before reconnect, successfully acknowledged
  decisions after reconnect, and any retained failures.
- Pollution report local/server counts before and after reconciliation.
- Network log showing no required API dependency during the offline journey.
- Any failed assets, storage errors, stale-data labels or user-visible blockers.

## Accelerated demonstration

A shortened offline simulation may be used for a presentation, but label it
**accelerated demo — not the real 35-minute acceptance run**. It does not replace
the documented real run.

## Current execution status

**Not yet run.** This document is the reproducible protocol, not evidence of a
successful 35-minute test. The real run depends on the integrated UI, approved
Data Detective API adapter and M1.4 service-worker PR.
