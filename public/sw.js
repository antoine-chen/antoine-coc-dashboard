self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

/** N'accepte que des chemins du même site (pas d'URL externe dans une notification). */
function safeUrl(value) {
  try {
    const url = new URL(value || '/', self.location.origin)
    return url.origin === self.location.origin ? url.pathname + url.search : '/'
  } catch {
    return '/'
  }
}

self.addEventListener('push', event => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const options = {
    body: data.body || '',
    icon: '/icon.svg',
    data: { url: safeUrl(data.url) },
  }
  if (data.tag) { options.tag = data.tag; options.renotify = true }
  event.waitUntil(self.registration.showNotification(data.title || 'COC Dashboard', options))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = safeUrl(event.notification.data && event.notification.data.url)
  event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
        for (const client of clients) {
          if ('focus' in client) return client.focus()
        }
        return self.clients.openWindow(url)
      })
  )
})