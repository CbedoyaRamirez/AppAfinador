/* Service worker (RNF-05, ADR-07). This file is a template: scripts/build-sw.mjs
 * replaces the precache list and version in out/sw.js after `next build`. */
const VERSION = "__VERSION__";
const PRECACHE = /*__PRECACHE__*/ [];
const CACHE = `afinador-${VERSION}`;
/** App base path from the registration scope: "/" locally, "/AppAfinador/" on GitHub Pages. */
const BASE = new URL(self.registration.scope).pathname;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("afinador-") && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// Updates wait until the user accepts the "new version" prompt.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

/**
 * Cache keys to try for a request path. Static export quirk (PLAN §6): the
 * client prefetches `ruta/__next.seg.__PAGE__.txt` while the build writes
 * `ruta/__next.seg/__PAGE__.txt`.
 */
function candidates(pathname) {
  const list = [pathname];
  const slash = pathname.lastIndexOf("/");
  const dir = pathname.slice(0, slash + 1);
  const name = pathname.slice(slash + 1);
  const segment = /^(__next\..+)\.([^.]+\.txt)$/.exec(name);
  if (segment) list.push(`${dir}${segment[1]}/${segment[2]}`);
  if (pathname === BASE || `${pathname}/` === BASE) {
    list.push(`${BASE}index.html`);
  } else if (!name.includes(".")) {
    list.push(`${pathname.replace(/\/$/, "")}.html`);
    list.push(`${pathname.replace(/\/$/, "")}/index.html`);
  }
  return list;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const key of candidates(url.pathname)) {
        const hit = await cache.match(key);
        if (hit) return hit;
      }
      try {
        return await fetch(request);
      } catch (error) {
        if (request.mode === "navigate") {
          const fallback = (await cache.match(`${BASE}index.html`)) || (await cache.match(`${BASE}404.html`));
          if (fallback) return fallback;
        }
        throw error;
      }
    })(),
  );
});
