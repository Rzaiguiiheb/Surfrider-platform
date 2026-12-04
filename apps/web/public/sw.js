/* Ocean Pulse app-shell cache. Bump this name when changing cache policy. */
const CACHE_NAME = "ocean-pulse-shell-v10";
const APP_SHELL = ["/", "/index.html", "/manifest.webmanifest", "/ocean-pulse.svg", "/surfquest-ocean.png", "/surfquest-gear.png", "/surfquest-session.png", "/surfquest-coast.png", "/crossing-roulette.webp"];

async function precacheProductionChunks(cache) {
  let manifest;
  try {
    const response = await fetch("/.vite/manifest.json", { cache: "no-store" });
    if (response.ok) manifest = await response.json();
  } catch {
    manifest = undefined;
  }

  if (manifest && typeof manifest === "object") {
    const assets = new Set();
    for (const entry of Object.values(manifest)) {
      if (typeof entry.file === "string" && entry.file.startsWith("assets/")) {
        assets.add("/" + entry.file);
      }
      for (const file of entry.css ?? []) {
        if (typeof file === "string" && file.startsWith("assets/")) assets.add("/" + file);
      }
    }
    if (assets.size > 0) {
      // Fail installation rather than silently activate a partially cached build.
      await cache.addAll([...assets]);
      return;
    }
  }

  // Fallback for the integration baseline before Vite's manifest is enabled.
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
        await Promise.all(APP_SHELL.map(async (path) => {
          const url = new URL(path, self.location.origin);
          url.searchParams.set("shell", CACHE_NAME);
          const response = await fetch(url, { cache: "no-store" });
          if (!response.ok) throw new Error("Offline app-shell asset unavailable: " + path);
          await cache.put(path, response);
        }));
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
      fetch(request, { cache: "no-store" }).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match("/index.html");
        return cached || Response.error();
      })
    );
    return;
  }

  // Production chunks and the Crossing photo share the same allowlisted cache.
  if (url.pathname === "/crossing-roulette.webp" || url.pathname.startsWith("/assets/")) {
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
