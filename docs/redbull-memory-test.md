# Red Bull memory budget — measurement protocol

## Official target

The SurfQuest cahier des charges sets a browser-memory target **below 300 MB**
during a representative team-defined journey. It asks the team to document the
browser, device, scenario and measurement, and explicitly says Lighthouse alone
does not prove total memory use.

This workstream starts the measurement tooling now. No baseline or final result
is claimed until the integrated application and representative journey exist.

## Measurement tool

`scripts/perf/redbull-memory-snapshot.mjs` uses Chrome DevTools Protocol and
Node 24's built-in WebSocket API; it adds no package dependency.

It records:
- Chrome process private-memory totals and per-process breakdown.
- Renderer-process private memory.
- Tab-level JavaScript heap used/total.
- DOM node, document, frame and event-listener counts.
- Browser version, app URL and timestamp.

The process-memory total is an aggregate across Chrome processes in the selected
profile, not a perfect per-tab attribution. Use a clean profile with one app tab
and record Chrome Task Manager's memory footprint as supporting evidence. Do not
substitute JS heap or Lighthouse for the 300 MB browser-memory target.

## Run on Windows

1. Install the repository's pinned Node 24 / npm 11 toolchain.
2. Build and serve the production-like frontend:

   ```powershell
   npm run build -w @ocean-pulse/web
   npm run preview -w @ocean-pulse/web -- --host 127.0.0.1 --port 4173
   ```

3. Start a clean Chrome profile with remote debugging:

   ```powershell
   & "$env:ProgramFiles\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --user-data-dir="$env:TEMP\ocean-pulse-redbull" --disable-extensions
   ```

4. Open `http://127.0.0.1:4173` in that Chrome profile.
5. Capture a snapshot:

   ```powershell
   $env:APP_URL = "http://127.0.0.1:4173"
   node scripts/perf/redbull-memory-snapshot.mjs
   ```

Snapshots are written to `artifacts/memory/`. Set `ENFORCE_MEMORY_LIMIT=1`
to make the script exit non-zero when the measured Chrome process total is at
or above the configured limit. The default limit is 300 MiB.

## Representative journey

Use a production build, a clean profile and realistic demo data. After one warm-up
run, capture snapshots at these checkpoints:

1. **Idle baseline:** app loaded, no optional map/chart/AI feature opened.
2. **Peak journey:** open a spot and its detail, open equipment cards, prepare a
   crossing, open family cards/quiz, save a quiz answer, create a Data Detective
   decision, and create a pollution report.
3. **Offline reload:** complete the Getlink offline journey, including the two
   reloads and reconnect test defined in `docs/getlink-offline-test.md`.
4. **Post-reconnect:** sync queued decisions/reports and return to the home page.
5. **Settled memory:** wait 60 seconds without interaction and capture again.
6. **Repeatability:** repeat the journey three times in the same tab and compare
   post-journey snapshots for retained growth.

For each checkpoint, record the browser version, OS/device, commit SHA, scenario,
network state, Chrome Task Manager memory footprint, process-memory aggregate,
JS heap and DOM/event-listener counts.

## Results template

| Commit | Device / OS | Browser | Checkpoint | Chrome memory (MB) | JS heap (MB) | Result |
|---|---|---|---|---:|---:|---|
| Not measured | Not measured | Not measured | Baseline | — | — | Pending integrated app |

Do not fill this table with estimates. Attach actual snapshot JSON and a screenshot
or written capture from Chrome Task Manager for the final evidence.

## Optimization checklist

- Lazy-load map, charts and AI modules only when opened.
- Use WebP/AVIF, responsive thumbnails and image lazy loading.
- Avoid autoplay video and heavy animation.
- Paginate lists and avoid retaining full API responses in React state.
- Release object URLs and event listeners; clear timers on unmount.
- Avoid duplicate global copies of the same offline content.
- Keep only selected travel-pack resources in the prepared pack.
- Compare repeated-journey snapshots to identify leaks or retained state.
