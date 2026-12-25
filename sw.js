// Создан скриптом frontend/scripts/build-pages.mjs
const CACHE = "zabonlab-pages-7d1d0fe5e2ee";
const FILES = ["./","tg/","site/site.css","site/manifest.webmanifest","site/icon-192.png","site/fonts/noto-sans-cyrillic-ext-wght-normal.3nu59bct404ec.woff2","site/fonts/noto-sans-cyrillic-wght-normal.3zok7wrwvaysp.woff2","site/fonts/noto-sans-latin-wght-normal.05o5-i1cea2yx.woff2"];
addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => skipWaiting())));
// На этом адресе живут и другие проекты, поэтому удаляем только свои старые копии.
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("zabonlab-pages-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(registration.scope)) return;
  e.respondWith(fetch(e.request).catch(async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
