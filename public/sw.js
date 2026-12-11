const CACHE_NAME = 'coc-dashboard-v3'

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

  if (request.mode === 'navigate') {
    event.respondWith(
        fetch(request, { cache: 'no-store' }).catch(async () => {
          const cache = await caches.open(CACHE_NAME)
          return (await cache.match('/')) || Response.error()
        })
    )
    return
  }

  if (/\/(assets\/|sw\.js$)/.test(new URL(request.url).pathname)) {
    event.respondWith(fetch(request, { cache: 'no-store' }))
  }
})

self.addEventListener('push', (event) => {
  let payload = {}

  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data?.text() || '' }
  }

  event.waitUntil(self.registration.showNotification(
      payload.title || 'COC Dashboard',
      {
        body: payload.body || 'Une amélioration nécessite ton attention.',
        icon: '/icon.svg',
        badge: '/icon.svg',
        tag: payload.tag || undefined,
        data: { url: payload.url || '/' },
        renotify: false,
      }
  ))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const target = new URL(
      event.notification.data?.url || '/',
      self.location.origin
  ).href

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    })

    for (const client of windows) {
      if ('focus' in client) {
        await client.focus()
        if ('navigate' in client) await client.navigate(target)
        return
      }
    }

    if (self.clients.openWindow) {
      await self.clients.openWindow(target)
    }
  })())
})
