// Service worker：network-first（先抓網路版，失敗才用快取），避免改版後看到舊畫面
const CACHE = 'workspace-v1';
const SHELL = ['./', './index.html', './style.css', './app.js', './config.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;
  // 只處理本站檔案與 Firebase SDK；Firestore、登入等連線不經過這裡
  if (!same && !url.href.startsWith(FIREBASE_SDK)) return;
  e.respondWith((async () => {
    try {
      // 本站檔案略過瀏覽器 HTTP 快取，一律向伺服器確認是否有新版
      const res = await fetch(req, same ? { cache: 'no-cache' } : undefined);
      if (res.ok){ const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
      return res;
    } catch (err) {
      const hit = await caches.match(req, { ignoreSearch: true })
        || (req.mode === 'navigate' && await caches.match('./index.html'));
      if (hit) return hit;
      throw err;
    }
  })());
});

// 點通知：切回已開啟的視窗，沒有就開新的
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = list.find(c => c.url.startsWith(self.registration.scope));
    return win ? win.focus() : self.clients.openWindow('./');
  })());
});
