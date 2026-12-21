// Service worker: guarda os arquivos do app para ele abrir mesmo sem internet (na quadra).
// Os vídeos NÃO passam por aqui: eles são abertos direto do aparelho.
// Caminhos relativos: funcionam em localhost e em /kinovea-mobile/ no GitHub Pages.
const CACHE = 'kinovea-v6';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./', 'manifest.webmanifest', 'icon.svg', 'favicon-32.png', 'icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // Apaga caches de versões antigas.
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

// Estratégia "rede primeiro": tenta buscar a versão nova; sem internet, usa a guardada.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('./'))),
  );
});
