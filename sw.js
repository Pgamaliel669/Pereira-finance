"use strict";
/* Pereira Finance — Service Worker (PWA)
   Cachea solo los archivos propios de la app para funcionar sin conexión.
   Los datos financieros viven en localStorage, nunca en la caché. */

const CACHE_NAME = "pereira-finance-v2";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.json"
];
/* Iconos opcionales: si aún no están en el repo, su 404 no debe tumbar la instalación */
const OPTIONAL_ASSETS = [
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS)
        .then(() => Promise.all(OPTIONAL_ASSETS.map((url) => cache.add(url).catch(() => null)))))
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
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match("./index.html")))
  );
});
