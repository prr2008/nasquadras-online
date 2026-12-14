// Service worker do app (app.nasquadras.online).
// Só guarda a tela "sem conexão" e o ícone. Todo o resto vem sempre da rede,
// para o app nunca mostrar dados velhos de cobertura.
const CACHE = 'nq-offline-v1';
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/img/app-icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Só as aberturas de página; chamadas à API, fotos e vídeos passam direto.
  if (req.mode !== 'navigate') return;
  event.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE)) || Response.error()));
});
