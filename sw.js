/**
 * GIP · ITO Recepciones — Service Worker.
 *
 * Guarda la app en el teléfono para que abra sin señal (en obra, subterráneos, losas).
 * - Página, configuración y código: primero la red (así llegan las actualizaciones); sin señal, la copia guardada.
 * - Imágenes de la app y tipografías: la copia guardada, y se renueva por detrás.
 * - Las llamadas al servidor (Apps Script) no pasan por aquí: los datos sin señal los maneja la cola de la app.
 *
 * Si cambia la lista de archivos, suba el número de VERSION.
 */
const VERSION = 'gip-ito-13';
const BASICOS = ['./', 'index.html', 'config.js', 'compartido.js', 'manifest.webmanifest', 'logo-gip.png', 'marca-gip.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(BASICOS.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () { /* se guarda en el próximo uso */ }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function primeroRed(req) {
  return caches.open(VERSION).then(function (c) {
    const red = fetch(req).then(function (r) { if (r && r.ok) c.put(req, r.clone()); return r; });
    /* Si la red no responde en 4 segundos, se usa la copia guardada. */
    const espera = new Promise(function (res) { setTimeout(res, 4000); }).then(function () { return c.match(req, { ignoreSearch: true }); });
    return Promise.race([red.catch(function () { return null; }), espera]).then(function (r) {
      return r || red.catch(function () { return null; }).then(function (r2) {
        return r2 || c.match(req, { ignoreSearch: true }).then(function (r3) { return r3 || (req.mode === 'navigate' ? c.match('index.html') : null); });
      });
    }).then(function (r) { return r || new Response('Sin señal y sin copia guardada.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); });
  });
}

function primeroCopia(req) {
  return caches.open(VERSION).then(function (c) {
    return c.match(req).then(function (r) {
      const red = fetch(req).then(function (x) { if (x && (x.ok || x.type === 'opaque')) c.put(req, x.clone()); return x; }).catch(function () { return r; });
      return r || red;
    });
  });
}

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (req.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/')) e.respondWith(primeroRed(req));
    else if (/\.(png|jpg|svg|ico)$/.test(url.pathname)) e.respondWith(primeroCopia(req));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') e.respondWith(primeroCopia(req));
});
