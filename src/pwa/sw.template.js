// Шаблон service worker. Плейсхолдеры __…__ заполняет плагин в vite.config.ts.
const SHELL = 'ryvok-shell-__SHELL_VERSION__';
const HEAVY = 'ryvok-heavy-__HEAVY_VERSION__';
const SHELL_FILES = __SHELL_FILES__;
const HEAVY_FILES = __HEAVY_FILES__;
const isHeavy = (url) => /\/(wasm|models)\//.test(new URL(url).pathname);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(SHELL_FILES.map((u) => new Request(u, { cache: 'reload' })));
    // Новая версия включается сразу, не дожидаясь, пока закроют все вкладки с игрой
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ryvok-') && k !== SHELL && k !== HEAVY) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Страница просит заранее скачать модель и wasm, чтобы камера работала без интернета.
self.addEventListener('message', (e) => {
  if (e.data !== 'warm') return;
  e.waitUntil((async () => {
    const c = await caches.open(HEAVY);
    for (const u of HEAVY_FILES) if (!(await c.match(u))) await c.add(u).catch(() => {});
  })());
});

/** Страницу игры берём из сети (так всегда видна свежая версия), а без интернета — из кеша */
async function page(e) {
  const cached = () => caches.match('./index.html', { ignoreSearch: true });
  const net = fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(SHELL).then((c) => c.put('./index.html', copy))); }
    return res;
  });
  // на очень медленном интернете через 4 секунды показываем сохранённую версию
  const slow = new Promise((r) => setTimeout(r, 4000)).then(cached);
  try {
    const first = await Promise.race([net, slow]);
    return first ?? (await net);
  } catch {
    return (await cached()) ?? Response.error();
  }
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') { e.respondWith(page(e)); return; }
  e.respondWith((async () => {
    const hit = await caches.match(request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.status === 200 && isHeavy(request.url)) {
      const copy = res.clone();
      e.waitUntil(caches.open(HEAVY).then((c) => c.put(request, copy)));
    }
    return res;
  })());
});
