# M1 shared report contract — proposal for Issue #6

Status: **proposed; not frozen**. This package is the single source for runtime
validation and TypeScript wire types. The API and browser outbox should import
these definitions instead of maintaining duplicate request shapes.

## Proposed create request

`POST /api/reports` with a verified bearer session and a JSON body:

- `clientReportId`: client-generated stable idempotency key (1–128 chars).
- `category`: currently provisional values `plastic | oil | waste | other`.
- `description`: trimmed, 1–2,000 characters.
- `location`: discriminated union of validated latitude/longitude or a manual
  location description (3–200 chars).
- `observedAt`: ISO-8601 timestamp including timezone offset.

The provisional category list is not an official Surfrider taxonomy. The official
brief must be checked before this list is frozen. The coordinate/manual-location
union is a proposal to support field reports where GPS is unavailable; the
official brief and reviewer decision determine whether coordinates are mandatory.

## Identity and authorization

- Browser sends a bearer access token from the selected identity provider.
- API verifies signature, issuer, audience, expiry and not-before claims using
  the provider's supported verification mechanism before constructing
  `VerifiedIdentity`.
- The API derives reporter identity exclusively from the verified token subject;
  body-supplied account/reporter IDs are not accepted.
- M1 admin access is read-only. Admin role is resolved from server-controlled
  storage/configuration keyed by the verified subject. Client metadata and
  unverified token role claims never grant admin access.
- No custom password store, home-grown JWT issuance or provider-specific
  implementation is selected by this contract. Provider choice and provisioning
  are still an explicit team decision; Supabase Auth remains a candidate only.

## Idempotency and response semantics

Unique database key: `(reporterId, clientReportId)`.

- First accepted request: HTTP 201 and the canonical report receipt.
- Same key and same canonical validated payload: HTTP 200 and the original receipt.
- Same key with a different canonical payload: HTTP 409 with
  `REPORT_IDEMPOTENCY_CONFLICT`.
- Authentication failure: HTTP 401 `AUTHENTICATION_REQUIRED`.
- Authenticated non-admin accessing admin listing: HTTP 403 `FORBIDDEN`.
- Invalid body: HTTP 400 `VALIDATION_ERROR`.

Canonical comparison is server-side over normalized validated fields. The server
must never trust a client-provided reporter ID or client sync status.

## State ownership

- Client-only sync state: `pending | syncing | synced | failed`; remains local
  Dexie metadata and is not a server report verification state.
- Server report receipt state: `received` only in this first slice.
- Reports are immutable after submission in M1. Similar observations are
  preserved; no automatic deduplication, deletion or merge.
- Admin listing is read-only. Verification workflow is outside this contract.

## Package boundaries

- `packages/shared`: Zod schemas, inferred request/response types and stable
  machine-readable API error codes.
- `apps/api`: token verification adapter, trusted identity, role lookup,
  persistence, idempotency and HTTP mapping.
- `apps/web`: form/client validation and typed API client; never supplies
  trusted reporter identity or admin role.
- Dexie outbox: stores the immutable `CreateReportRequest` snapshot and client
  sync metadata; it does not own server authorization or verification status.

## Explicit review required before freezing

Josef and Iheb: please approve or specify changes for (1) provisional categories
against the official brief, (2) coordinate/manual fallback and precision policy,
(3) timestamp semantics, (4) provider and token-verification configuration,
(5) server-side admin role source, and (6) response/error semantics. Until those
are approved, Issue #6 remains open and implementation in Issue #7 remains gated.
