# Surf API

These endpoints are preliminary integration contracts, not a Decathlon partnership or a real rewards system. The existing report API is unchanged.

- `GET /api/surf/spots?q=...` returns filtered example locations with stable IDs. They are not a complete or verified surf guide.
- `GET /api/surf/spots/:id/forecast` queries Open-Meteo Marine with a timeout. It returns the source, retrieval time, GMT model time, units and available values. 404 means unknown spot; 502 means the provider was unavailable or returned unusable data. A forecast is not a safety assessment.
- `GET /api/surf/products?category=wetsuit` returns a small example catalogue. `pricesAreLive` is false and prices are indicative EUR prices from Decathlon France, checked on the stated date. Check the product page before purchase. This is not the official challenge dataset.
- `GET /api/surf/sessions` requires the configured bearer token and returns up to 100 sessions for the verified subject, most recent first.
- `POST /api/surf/sessions` requires a bearer token and `Idempotency-Key` equal to `clientId`. Example body: `{"clientId":"0d8f5732-5e0f-4b51-bd4e-86dd9eac7400","spot":"Biarritz","minutes":60,"notes":"","recordedAt":"2026-12-04T10:00:00Z"}`. New creates return 201; an identical replay returns 200; the same ID with different data returns 409. The owner comes from the verified token. The browser retains and retries local sessions on reconnect or sign-in; it does not yet restore sessions from the server onto a different device.

- `POST /api/surf/decisions` accepts a bearer token and matching `Idempotency-Key`. Body: `{"clientId":"0d8f5732-5e0f-4b51-bd4e-86dd9eac7400","source":"Open-Meteo","metric":"wave_height","originalValue":40,"proposedValue":4,"action":"reject","reason":"Needs review"}`. It stores an account-owned audit entry, and returns 201, 200 for replay or 409 for conflicting reuse. `GET /api/surf/decisions` lists the authenticated account's most recent 100 entries. This initial contract does not alter source observations and does not provide cross-account admin access. The existing offline queue is not yet connected to it.

Apply migrations with `npm run db:migrate:deploy -w @ocean-pulse/api` after configuring `DATABASE_URL`. Session storage does not create, synchronize, or redeem game tokens. Real database migration/concurrency and live authentication acceptance tests are still required.
