const CACHE_VERSION = "nexum-pos-pwa-v2-20260605";
const APP_ASSETS = [
  "./manifest.webmanifest",
  "./nexumpos-icon.png",
  "./default.jpg"
];

// Detectar si estamos bajo protocolo file:// (Electron en producción)
const IS_FILE_PROTOCOL = self.location.protocol === "file:";

self.addEventListener("install", (event) => {
  if (IS_FILE_PROTOCOL) {
    console.warn("[SW] Protocolo file:// detectado, deshabilitando Service Worker.");
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  if (IS_FILE_PROTOCOL) {
    // Auto-desregistrar el SW bajo protocolo file://
    self.registration.unregister();
    return;
  }
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  // Bajo protocolo file://, no interceptar nada
  if (IS_FILE_PROTOCOL) return;

  const { request } = event;

  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (requestUrl.pathname.endsWith("/sw.js")) return;

  const acceptsHtml = request.headers.get("accept")?.includes("text/html");
  const isNavigation = request.mode === "navigate" || request.destination === "document" || acceptsHtml;

  if (isNavigation) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put("./index.html", copy));
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
