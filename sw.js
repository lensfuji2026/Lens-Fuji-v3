// Lens Fuji: giúp app mở được khi mất mạng.
// Có mạng thì luôn lấy bản mới nhất; mất mạng mới dùng bản đã lưu.
// Không lưu dữ liệu Google Sheet (đơn hàng) ở đây.
const CACHE = 'lensfuji-app-1';
const CDN = 'https://cdn.tailwindcss.com/';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
    try { await c.put(CDN, await fetch(CDN, { mode: 'no-cors' })); } catch (err) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('lensfuji-app-') && k !== CACHE) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

async function networkFirst(req, key, waitMs) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then(async (r) => {
    if (r.ok || r.type === 'opaque') await c.put(key, r.clone());
    return r;
  });
  net.catch(() => {});
  const old = await c.match(key);
  if (!old) return net;
  const slow = new Promise((ok) => setTimeout(() => ok(old), waitMs));
  return Promise.race([net.catch(() => old), slow]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const base = new URL('./', self.location.href);
  if (url.origin === new URL(CDN).origin) { e.respondWith(networkFirst(req, CDN, 3000)); return; }
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
  if (req.mode === 'navigate') {
    const home = url.pathname === base.pathname || url.pathname === base.pathname + 'index.html';
    if (home) e.respondWith(networkFirst(req, './', 4000));
    return;
  }
  const name = url.pathname.slice(base.pathname.length);
  if (FILES.includes(name)) e.respondWith(networkFirst(req, name, 3000));
});
