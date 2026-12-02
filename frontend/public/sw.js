/* Service Worker do CodeCK: shell do app em cache versionado, assets imutáveis, fallback offline de navegação,
   sincronização em segundo plano e Web Push. Conteúdo de aulas e fila de eventos ficam no IndexedDB (por conta). */
const VERSION = '__BUILD_ID__';
const SHELL = 'codeck-shell-' + VERSION;
const ASSETS = 'codeck-assets-' + VERSION;
const PRECACHE = ['/', '/index.html', '/manifest.webmanifest', '/favicon.png', '/brand/codeck-arena.svg', '/brand/zolack-cabeca.svg', '/logo-320.png',
  '/icons/icon-192.png', '/zolack/acenar-parado.png', '/zolack/pensar-parado.png', '/zolack/comemorar-parado.png',
  '/zolack/repouso-parado.png', '/zolack/carinho-parado.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Descarta caches de versões anteriores (política de atualização).
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('codeck-') && k !== SHELL && k !== ASSETS).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/v3/') || url.pathname.startsWith('/swagger-ui')) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(SHELL).then((c) => c.put('/index.html', copy));
      return res;
    }).catch(() => caches.match('/index.html')));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/zolack/') || url.pathname.startsWith('/brand/') || url.pathname.startsWith('/icons/') || url.pathname.endsWith('.wasm')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(ASSETS).then((c) => c.put(req, copy)); }
      return res;
    })));
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'codeck-sync') {
    event.waitUntil(self.clients.matchAll({ includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage({ type: 'codeck-sync' }))));
  }
});

const TEXT = {
  'pt-BR': { study: 'Que tal uma sessão curta hoje?', streak: 'Sua ofensiva espera por você hoje.', reviews: 'Você tem revisões pendentes.', new_content: 'Há conteúdo novo no CodeCK.' },
  en: { study: 'How about a short session today?', streak: 'Your streak is waiting for you today.', reviews: 'You have pending reviews.', new_content: 'There is new content on CodeCK.' },
};

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  const lang = (self.navigator && self.navigator.language || 'pt-BR').toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
  const body = (TEXT[lang] && TEXT[lang][data.kind]) || TEXT[lang].study;
  event.waitUntil(self.registration.showNotification('CodeCK', { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'codeck-' + (data.kind || 'info') }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => {
    for (const c of cs) if ('focus' in c) return c.focus();
    return self.clients.openWindow('/aprender');
  }));
});
