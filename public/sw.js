// Offline cache for PetGuide. Registered in production only (see index.tsx).
// - The build (vite.config.ts, offlineBuild) writes the app shell list into PRECACHE: index.html, every hashed JS,
//   CSS and font file, the icon, the intro media and the small model descriptions. They are cached on install, so
//   every screen works offline after the first visit, not only the ones already opened.
// - A new build changes this file, so the browser installs the new worker next to the old one. It waits until the
//   page says "update" (the update prompt), then takes over and the page reloads.
// - The image models and their engine are not in the shell. The page saves them to the 'petguide-models' cache on
//   first use or from Settings, and can remove them (lib/imageModel.ts). This worker only serves what is there.
const PRECACHE = self.__PRECACHE || [];
const VERSION = self.__VERSION || 'dev';
const BASE = self.__BASE || '/'; // where the site lives, e.g. '/PetGuide-AI/' on GitHub Pages
const SHELL = `petguide-shell-${VERSION}`;
const MODELS = 'petguide-models';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)));
});

self.addEventListener('message', e => {
  if (e.data === 'update') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== MODELS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/** A video asks for byte ranges; answer them from the cached file so the intro plays offline too. */
async function ranged(req, res) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return res;
  const buf = await res.arrayBuffer();
  const start = m[1] ? Number(m[1]) : Math.max(0, buf.byteLength - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream', 'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`, 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' },
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  // Every route is the same index.html: serve the cached shell, the network only if it is missing.
  if (req.mode === 'navigate') {
    e.respondWith(caches.match(BASE, { cacheName: SHELL }).then(hit => hit || fetch(req)));
    return;
  }

  e.respondWith(caches.match(req, { ignoreVary: true }).then(async hit => {
    if (hit) return req.headers.has('range') ? ranged(req, hit) : hit;
    const res = await fetch(req);
    // Anything else same-origin is kept for next time, except the large model files, which only the page saves.
    const big = url.pathname.endsWith('.onnx') || url.pathname.endsWith('.wasm');
    if (res.status === 200 && res.type === 'basic' && !big) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); }
    return res;
  }));
});
