// The build replaces these tokens with a content hash and the published asset paths.
const version = __BUILD_VERSION__
const assets = __BUILD_ASSETS__
const scope = new URL(self.registration.scope)
const cachePrefix = 'nightlightcalc:' + scope.pathname + ':'
const previousCachePrefix = 'nebesky-atlas:' + scope.pathname + ':'
const cacheName = cachePrefix + version
const indexUrl = new URL('index.html', scope).href

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    try {
      for (let offset = 0; offset < assets.length; offset += 24) {
        const batch = assets.slice(offset, offset + 24)
        await cache.addAll(batch.map((path) => new Request(new URL(path, scope), { cache: 'reload' })))
      }
    } catch (error) {
      await caches.delete(cacheName)
      throw error
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names
      .filter((name) => name.startsWith(previousCachePrefix) || (name.startsWith(cachePrefix) && name !== cacheName))
      .map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return

  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    const target = request.mode === 'navigate' ? indexUrl : url.pathname
    const cached = await cache.match(target)
    return cached || fetch(request)
  })())
})
