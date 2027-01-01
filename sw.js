const CACHE = 'olivia-v31';
const FILES = ['./', 'index.html', 'favicon.png', 'icon-192.png', 'icon-512.png', 'css/app.css', 'css/app2.css', 'css/polish.css', 'css/dash2.css', 'css/skin2.css', 'css/shell.css', 'js/core.js', 'js/p1.js', 'js/p2.js', 'js/p3.js', 'js/p4.js', 'js/p5.js', 'js/p6.js', 'js/catalog-seed.js', 'js/calc.js', 'js/p7.js', 'js/p8.js', 'js/reset.js', 'js/dash2.js', 'js/skin2.js', 'js/supa.js', 'js/supa-sync.js', 'js/icons.js', 'js/phone.js', 'js/images.js', 'js/p9.js', 'js/stock.js', 'js/p10.js', 'js/erp.js', 'js/p11.js', 'js/ai-chat.js', 'js/auth.js', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
