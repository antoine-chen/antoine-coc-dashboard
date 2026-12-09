const CACHE_NAME = 'coc-dashboard-v2'

self.addEventListener('install', (event) => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()

    await Promise.all(
        keys
            .filter((key) => key.startsWith('coc-dashboard-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
    )

    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request

  if (
      request.method !== 'GET' ||
      new URL(request.url).origin !== self.location.origin
  ) return

  // Toujours récupérer la dernière version du HTML
  if (request.mode === 'navigate') {
    event.respondWith(
        fetch(request, { cache: 'no-store' }).catch(async () => {
          const cache = await caches.open(CACHE_NAME)
          return (await cache.match('/')) || Response.error()
        })
    )
    return
  }

  // Ne jamais servir d'anciens fichiers JS/CSS
  if (/\/(assets\/|sw\.js$)/.test(new URL(request.url).pathname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }))
  }
})
