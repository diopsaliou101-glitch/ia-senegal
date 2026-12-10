/* IA Sénégal : fonctionnement hors-ligne (service worker) */
const V = 'ias-v1.33';
const CORE = ['./ia-senegal.html', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const LIBS = ['https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/+esm', 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/+esm'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await c.addAll(CORE);
    for (const u of LIBS) { try { await c.add(new Request(u, { mode: 'cors' })); } catch (_) {} }
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ias-') && k !== V) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range')) return;
  // La page : d'abord internet (pour recevoir les mises à jour), sinon la copie gardée
  if (r.mode === 'navigate' || (u.origin === location.origin && u.pathname.endsWith('.html'))) {
    e.respondWith((async () => {
      try {
        const n = await fetch(r, { cache: 'no-store' });
        // On ne garde que la vraie page de l'application (pas la page de redirection)
        if (n.ok && !n.redirected && u.pathname.endsWith('/ia-senegal.html')) (await caches.open(V)).put('./ia-senegal.html', n.clone());
        return n;
      } catch (_) {
        return (await caches.match('./ia-senegal.html')) || Response.error();
      }
    })());
    return;
  }
  // Aides vocales (aide-*.webm) : d'abord internet pour avoir la dernière version, sinon la copie gardée
  if (u.origin === location.origin && /\/aide-[\w-]+\.webm$/.test(u.pathname)) {
    e.respondWith(fetch(r).then(n => { if (n.ok) { const c = n.clone(); caches.open(V).then(k => k.put(r, c)); } return n; }).catch(() => caches.match(r).then(m => m || Response.error())));
    return;
  }
  // Fichiers du site et bibliothèques versionnées (jsdelivr) : d'abord la copie gardée
  if (u.origin === location.origin || u.hostname === 'cdn.jsdelivr.net') {
    e.respondWith((async () => {
      const m = await caches.match(r, { ignoreSearch: u.origin === location.origin });
      if (m) return m;
      const n = await fetch(r);
      if (n.ok && (n.type === 'basic' || n.type === 'cors')) (await caches.open(V)).put(r, n.clone());
      return n;
    })());
  }
  // Le reste (Openverse, modèles d'IA déjà gardés par leurs bibliothèques) : normal
});
