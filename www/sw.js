// Offline-first service worker: precache the app shell, serve cache first.
const CACHE = 'naalplan-v7';
const SHELL = [
  './', './index.html', './styles.css', './app.js', './db.js', './i18n.js', './avatar.js', './config.js', './sync.js', './avatar-editor.js', './water.js', './i18n-ai.js', './budget.js', './ai.js', './i18n-x.js', './extras.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).catch(() => caches.match('./index.html')))
  );
});

// Notification buttons (Drank / Snooze): tell the open app, or open it with the action.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const action = e.action || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    if (cs.length) { cs[0].focus(); if (action) cs[0].postMessage({ type: 'water', action }); return; }
    return self.clients.openWindow('./' + (action ? '?act=' + action : ''));
  }));
});
