// Bump the version when changing any asset. Let existing tabs finish on their version.
const prefix = 'clear-mind-shell-' + self.registration.scope + '-'
const cacheName = prefix + 'v1'
const paths = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './icons/mark.svg', './icons/192.png', './icons/512.png',
  './js/app.js', './js/backup.js', './js/dates.js', './js/evidence.js', './js/flows.js',
  './js/library.js', './js/model.js', './js/settings.js', './js/storage.js', './js/ui.js'
]
const assets = new Set(paths.map(path => new URL(path, self.registration.scope).href))
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assets].map(url => new Request(url, {cache: 'reload'})))))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !assets.has(event.request.url)) return
  event.respondWith(caches.open(cacheName).then(async cache => await cache.match(event.request) || fetch(event.request)))
})
