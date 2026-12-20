// Version the cache whenever a shell file changes. Keep the old worker alive
// until its tabs close, so an update never mixes two versions of the app.
const name = 'stone-time-chamber-v1'
const root = new URL('./', self.location.href)
const shell = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'art/mark.svg', 'art/icon-192.png', 'art/icon-512.png',
  'art/crossing.svg', 'art/room.svg', 'art/signal.svg',
  'src/app.js', 'src/model.js', 'src/boards.js', 'src/ui.js',
  'src/util.js', 'src/crossing.js', 'src/memory.js', 'src/signal.js',
  'src/expedition.js', 'examples/night-market.json'
]
self.addEventListener('install', event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll(shell)))
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('stone-time-chamber-') && key !== name) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(root.href)) return
  event.respondWith((async () => {
    const cache = await caches.open(name)
    return await cache.match(req,{ignoreSearch:true}) || fetch(req)
  })())
})
