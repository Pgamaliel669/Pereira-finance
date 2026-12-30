"use strict";
/* Pereira Finance — Service Worker (PWA)
   Cachea solo los archivos propios de la app para funcionar sin conexión.
   Los datos viven en IndexedDB/localStorage, nunca en la caché. */

const CACHE_NAME = "pereira-finance-f42"; /* v2.0.0: fuerza refresco al fusionar */
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./src/validation.js",
  "./src/engine.js",
  "./src/db.js",
  "./src/migrations.js",
  "./src/domains.js",
  "./src/sync.js",
  "./src/persistence.js",
  "./src/backups.js",
  "./src/crypto-export.js",
  "./src/ui.js",
  "./src/init.js",
  "./manifest.json",
  "./assets/icons/Icono-192.png",
  "./assets/icons/Icono-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      /* add individual con catch: un 404 puntual no tumba la instalación */
      .then((cache) => Promise.all(ASSETS.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Estrategia: red primero para HTML (versión fresca), caché como respaldo sin conexión */
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        /* Solo se cachean respuestas correctas del propio origen */
        if (response.ok && new URL(event.request.url).origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("./index.html")))
  );
});
