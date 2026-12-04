# Functional frontend (#18)

Branch based on integration/m1. Includes navigation, marine forecast via Open-Meteo (https://open-meteo.com/en/docs/marine-weather-api), adaptive equipment checklist, Supabase sign-in for pre-provisioned accounts, report composer and account-scoped local queue. No forecast values are fabricated. Network and API readiness are shown separately.

## Run
From root use Node 24/npm 11, run npm install (the root lockfile must be regenerated for the newly pinned Supabase SDK), npm run check, start PostgreSQL and API as in docs/integration.md, and npm run dev. Copy apps/web/.env.example to apps/web/.env.local and configure the project HTTPS URL and **publishable** key (sb_publishable_ prefix). Never use a service-role or secret key. Provision an account through the Supabase project. No anonymous account or mock-auth production fallback.

## Boundaries
The sign-in adapter stores tokens in memory only; reauthentication online is required after page reload. IndexedDB records remain retained, but inaccessible through the UI until reauthentication. The local report mapper follows the approved #6 proposal; replace its duplicated category constants and add shared schema parsing when #17 is integrated. The foreground worker is not started by this branch; reports remain pending locally. Wire getSyncSession to Iheb's startForegroundSync after #16 and #17 and #7 land, including authenticated session-change and save triggers, and test account switching. No claims of offline reload compliance or official challenge completion. The equipment checklist is general guidance, not a Decathlon product catalogue.

## Verification
New pure-function tests for forecast parsing, equipment selection and report draft mapping are committed. Clean dependency install, build, lint, unit tests, browser and provider/API integration were not executed in this environment. Validate on a real network-enabled checkout and CI before merging. Open-Meteo availability and account provisioning are external dependencies.
