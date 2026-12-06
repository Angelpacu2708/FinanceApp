// Guarda la app en caché para que funcione sin conexión.
// Sube el número de versión cada vez que cambies algún archivo.
const CACHE_NAME = 'mis-gastos-v5';
const CACHED_FILES = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/appState.js',
  './js/router.js',
  './js/homeLink.js',
  './js/sheet.js',
  './js/backup.js',
  './js/ocr.js',
  './js/receiptParser.js',
  './js/store.js',
  './js/defaults.js',
  './js/utils/format.js',
  './js/utils/icons.js',
  './js/utils/toast.js',
  './js/views/shared.js',
  './js/views/month.js',
  './js/views/movements.js',
  './js/views/savings.js',
  './js/views/settings.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (oEvent) => {
  oEvent.waitUntil(
    caches.open(CACHE_NAME)
      .then((oCache) => oCache.addAll(CACHED_FILES))
      .then(() => self.skipWaiting())
  );
});

// Borra las cachés de versiones anteriores
self.addEventListener('activate', (oEvent) => {
  oEvent.waitUntil(
    caches.keys()
      .then((aCacheNames) => Promise.all(aCacheNames.filter((sCacheName) => sCacheName !== CACHE_NAME).map((sCacheName) => caches.delete(sCacheName))))
      .then(() => self.clients.claim())
  );
});

// Red primero (para recibir actualizaciones); si no hay conexión, caché.
self.addEventListener('fetch', (oEvent) => {
  if (oEvent.request.method !== 'GET') return;
  oEvent.respondWith(
    fetch(oEvent.request)
      .then((oResponse) => {
        const bIsSameOrigin = new URL(oEvent.request.url).origin === self.location.origin;
        if (oResponse.ok && bIsSameOrigin) {
          const oResponseCopy = oResponse.clone();
          caches.open(CACHE_NAME).then((oCache) => oCache.put(oEvent.request, oResponseCopy));
        }
        return oResponse;
      })
      .catch(() => caches.match(oEvent.request, { ignoreSearch: true }))
  );
});
