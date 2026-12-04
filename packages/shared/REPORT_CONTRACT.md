# M1 shared report contract

Status: **approved M1 contract** (Issue #6). Category values remain provisional M1 values and are not an official Surfrider taxonomy.

## Create report

`POST /api/reports` requires a verified bearer access token and JSON body:
- `clientReportId`: UUID generated once by the client and reused for retries.
- `Idempotency-Key`: required HTTP header; must exactly equal body `clientReportId`.
- `category`: provisional M1 values `plastic | oil | waste | other`.
- `description`: trimmed, 1–2,000 characters.
- `location`: validated coordinates or manual fallback.
- `observedAt`: ISO-8601 timestamp including timezone offset.

Coordinates are range-validated before normalization to five decimal places. Timestamps are normalized to UTC ISO strings. Historical observations are accepted; timestamps more than five minutes in the future are rejected.

## Identity and authorization

The API verifies token signature, issuer, audience, expiry and not-before before creating a trusted identity. Reporter identity comes only from the verified subject. Admin access is read-only and comes only from server-controlled role configuration/storage. Client-supplied identity and role fields are rejected. No custom password system or insecure auth fallback is permitted. Provider credentials are deployment inputs and must never be committed.

## Idempotency and responses

Unique key: `(reporterId, clientReportId)`. Canonical payload hash is calculated from validated, normalized fields.
- New record: 201 with flat canonical receipt.
- Same key + same hash: 200 with original receipt.
- Same key + different hash: 409 `REPORT_IDEMPOTENCY_CONFLICT`.
- Invalid request: 400/422 `VALIDATION_ERROR`.
- Missing/invalid token: 401 `AUTHENTICATION_REQUIRED`.
- Authenticated non-admin admin-list request: 403 `FORBIDDEN`.
- 408, 429 and 5xx are retryable; 401 pauses client sync; 400/403/409/422 are terminal for that payload.

Reports are immutable in M1. Similar observations are preserved; no automatic deletion, merge or deduplication. Client sync state remains local.

## Package boundary

The package builds JavaScript and TypeScript declarations into `dist/`. Node consumers import built artifacts, never raw TypeScript source. The API workspace runs the shared build before its own build/typecheck/test/dev lifecycle.
