/* Ocean Pulse app-shell cache. Bump this name when changing cache policy. */
const CACHE_NAME = "ocean-pulse-shell-v1";
const APP_SHELL = ["/", "/index.html", "/manifest.webmanifest", "/ocean-pulse.svg"];

async function precacheProductionChunks(cache) {
  // Vite build.manifest exposes every entry, including lazy-loaded chunks.
  try {
    const response = await fetch("/.vite/manifest.json", { cache: "no-store" });
    if (response.ok) {
      const manifest = await response.json();
      const assets = new Set();
      for (const entry of Object.values(manifest)) {
        if (typeof entry.file === "string" && entry.file.startsWith("assets/")) {
          assets.add("/" + entry.file);
        }
        for (const file of entry.css ?? []) {
          if (typeof file === "string" && file.startsWith("assets/")) assets.add("/" + file);
        }
        // Precache small app assets/fonts; selected travel media is added by Prepare my crossing.
        for (const file of entry.assets ?? []) {
          if (
            typeof file === "string" &&
            file.startsWith("assets/") &&
            /\.(svg|png|jpe?g|webp|avif|woff2?|ttf|otf)$/i.test(file)
          ) assets.add("/" + file);
        }
      }
      if (assets.size > 0) {
        await cache.addAll([...assets]);
        return;
      }
    }
  } catch {
    // Fall back to the entry chunks discoverable from the production HTML.
  }

  const indexResponse = await cache.match("/index.html");
  if (!indexResponse) throw new Error("Offline app shell is missing.");
  const html = await indexResponse.text();
  const assets = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+)["']/g)]
    .map((match) => match[1])
    .filter(Boolean);
  if (assets.length === 0) throw new Error("No production entry chunks found to precache.");
  await cache.addAll([...new Set(assets)]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        await cache.addAll(APP_SHELL);
        await precacheProductionChunks(cache);
        await self.skipWaiting();
      })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("ocean-pulse-shell-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.headers.has("Authorization")) return;

  // Never cache API, health, authentication, admin, or report responses.
  if (/^\/(api|health|auth|admin)(\/|$)/.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match("/index.html");
        return cached || Response.error();
      })
    );
    return;
  }

  // Production chunks and selected travel assets share the same allowlisted cache.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;

        const response = await fetch(request);
        const cacheControl = response.headers.get("Cache-Control") || "";
        if (response.ok && response.type === "basic" && !/no-store|no-cache|private/i.test(cacheControl)) {
          await cache.put(request, response.clone());
        }
        return response;
      })
    );
  }
});
