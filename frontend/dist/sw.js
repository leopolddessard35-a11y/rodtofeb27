// Service worker de RoadToFeb27 (généré au build depuis frontend/sw.template.js).
// Garde l'interface sur l'iPhone pour qu'elle s'ouvre même quand le Mac est injoignable.
// Les données (/api) ne passent pas par ici : c'est src/offline.ts qui les garde.
const CACHE = "rtf27-2f5a5e896a";
const ASSETS = ["/assets/charts-DqS1eYzb.js","/assets/index--d_5uN1P.css","/assets/index-B32Ahv3r.js","/assets/react-RAQpmX6G.js"];
const STATIC = ["/manifest.webmanifest", "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png", "/favicon-32.png", "/favicon.ico", "/icon.svg"];
const NAV_TIMEOUT_MS = 5000;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One by one: a missing icon must not prevent the rest from being kept.
    await Promise.all(["/", ...ASSETS, ...STATIC].map((url) => cache.add(url).catch(() => undefined)));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function page(request) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), NAV_TIMEOUT_MS)),
    ]);
    if (res.ok) await cache.put("/", res.clone());
    return res;
  } catch {
    return (await cache.match("/")) || Response.error();
  }
}

async function kept(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") return event.respondWith(page(request));
  if (url.pathname.startsWith("/assets/") || STATIC.includes(url.pathname)) return event.respondWith(kept(request));
  // Anything else (the update check fetching "/") goes straight to the network.
});
