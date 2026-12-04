/*
 * BreadTrans offline notice (PWA), scope "/".
 *
 * It answers page loads only: always from the network, and offline.html when
 * the network fails. Nothing else is cached (no /api, no pages, no account
 * data), so a new release takes effect on the next load. Push notifications
 * stay with push-sw.js (scope "/push/").
 *
 * The name matters: app/layout.tsx unregisters any worker called sw.js and
 * deletes caches starting "breadtrans-cache-".
 */

const CACHE = "bt-offline-v1";
const OFFLINE_PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_PAGE, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith("bt-offline-") && key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(OFFLINE_PAGE).then((page) => page || Response.error())),
  );
});
