// 离线缓存。发布新版时改 VERSION，旧缓存会被清掉。
const VERSION = 'v6';
const FILES = [
  './',
  'index.html',
  'practice-06.html',
  'src/practice.js',
  'src/core/practice.js',
  'styles.css',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'src/app.js',
  'src/data/units.js',
  'src/data/sentences.js',
  'src/data/lexicon.js',
  'src/core/traps.js',
  'src/core/session.js',
  'src/core/progress.js',
  'src/core/hint.js',
  'src/core/flow.js',
  'src/core/text.js',
  'src/ui/fx.js',
  'src/ui/flow-view.js',
  'src/ui/scene.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 先用网络（拿到最新版），断网时退回缓存。
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
