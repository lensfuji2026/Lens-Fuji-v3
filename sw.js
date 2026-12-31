// Lens Fuji: giúp app mở được khi mất mạng.
// Có mạng thì luôn lấy bản mới nhất; mất mạng mới dùng bản đã lưu.
// Không lưu dữ liệu Google Sheet (đơn hàng) ở đây.
const CACHE = 'lensfuji-app-4';
const CDN = 'https://cdn.tailwindcss.com/';
const FONT_CSS = 'https://fonts.googleapis.com';
const FONT_FILE = 'https://fonts.gstatic.com';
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
  // Hỏi thẳng máy chủ, không dùng bản nhớ tạm 10 phút của GitHub
  const same = new URL(req.url).origin === self.location.origin;
  const net = (same ? fetch(req.url, { cache: 'no-cache' }) : fetch(req)).then(async (r) => {
    if (r.ok || r.type === 'opaque') await c.put(key, r.clone());
    return r;
  });
  net.catch(() => {});
  const old = await c.match(key);
  if (!old) return net;
  const slow = new Promise((ok) => setTimeout(() => ok(old), waitMs));
  return Promise.race([net.catch(() => old), slow]);
}

async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const old = await c.match(req.url);
  if (old) return old;
  const r = await fetch(req);
  if (r.ok) await c.put(req.url, r.clone());
  return r;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const base = new URL('./', self.location.href);
  if (url.origin === new URL(CDN).origin) { e.respondWith(networkFirst(req, CDN, 3000)); return; }
  if (url.origin === FONT_CSS) { e.respondWith(networkFirst(req, req.url, 3000)); return; }
  if (url.origin === FONT_FILE) { e.respondWith(cacheFirst(req)); return; }
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
  if (req.mode === 'navigate') {
    const home = url.pathname === base.pathname || url.pathname === base.pathname + 'index.html';
    if (home) e.respondWith(networkFirst(req, './', 4000));
    return;
  }
  const name = url.pathname.slice(base.pathname.length);
  if (FILES.includes(name)) e.respondWith(networkFirst(req, name, 3000));
});
