// La completa VitePWA al compilar: lista de { url, revision }
const PRECACHE_MANIFEST = self.__WB_MANIFEST || [];

// Un caché por versión: así no se mezclan archivos de dos compilaciones.
const huella = PRECACHE_MANIFEST.reduce(
  (h, e) => [...`${e.url}${e.revision}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, h), 7
);
const CACHE = `alacena-${huella}`;
const COMPARTIDOS = 'alacena-compartidos';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      Promise.all([...new Set(PRECACHE_MANIFEST.map(e => e.url))].map(async (url) => {
        // Los archivos de assets llevan huella en el nombre: si ya está, es idéntico y no se vuelve a bajar.
        const previo = /(^|\/)assets\//.test(url) && await caches.match(url);
        if (previo) return cache.put(url, previo);
        return cache.add(new Request(url, { cache: 'reload' }));
      })))
  );
});

// La versión nueva espera a que se acepte el aviso: reemplazarla con la app abierta
// dejaría sin sus archivos a la página en uso.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k !== CACHE && k !== COMPARTIDOS).map(k => caches.delete(k)));
      await clients.claim();
    })()
  );
});

/** Guarda lo que otra app compartió y abre AlacenaApp, que lo procesa. */
async function recibirCompartidos(request) {
  const form = await request.formData();
  const archivos = form.getAll('tickets').filter(f => typeof f !== 'string' && f.size);
  const texto = form.get('texto');
  if (!archivos.length && texto) archivos.push(new File([texto], 'Texto compartido.txt', { type: 'text/plain' }));
  const cache = await caches.open(COMPARTIDOS);
  await Promise.all(archivos.map((f, i) => cache.put(`/compartidos/${Date.now()}-${i}`, new Response(f, {
    headers: { 'Content-Type': f.type, 'X-Nombre': encodeURIComponent(f.name) }
  }))));
  return Response.redirect('/?compartido=1', 303);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.method === 'POST' && url.pathname === '/compartir') {
    event.respondWith(recibirCompartidos(request));
    return;
  }
  if (request.method !== 'GET') return;

  // Páginas: red primero, y sin conexión la copia guardada
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () =>
        (await caches.match('/index.html', { cacheName: CACHE })) || new Response('Sin conexión', { status: 503 }))
    );
    return;
  }

  // Archivos: caché primero
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      // El hosting responde index.html cuando un archivo no existe: eso no se guarda.
      const esHtml = (response.headers.get('Content-Type') || '').includes('text/html');
      if (response.ok && !esHtml) cache.put(request, response.clone());
      return response;
    })()
  );
});

// ── PUSH NOTIFICATIONS ──
self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const data = event.data.json();
    event.waitUntil(
      self.registration.showNotification(data.title || 'AlacenaApp', {
        body: data.body || '',
        icon: data.icon || '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        vibrate: [200, 100, 200],
        data: { url: data.url || '/', ...data.data },
        actions: data.actions || [],
        tag: data.tag || 'default',
        renotify: true,
        requireInteraction: true,
      })
    );
  } catch (e) {
    console.error('Push error:', e);
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          client.postMessage({ type: 'push-click', data: event.notification.data });
          return;
        }
      }
      if (clients.openWindow) clients.openWindow(url);
    })
  );
});
