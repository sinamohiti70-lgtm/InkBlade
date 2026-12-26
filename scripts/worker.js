self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith('inkblade-') && name !== VERSION)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  // Check for new releases on launch without interrupting an active duel.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          if (!response.ok) throw new Error('Page unavailable')
          return response
        })
        .catch(() => caches.open(VERSION).then((cache) => cache.match('index.html'))),
    )
    return
  }
  event.respondWith(
    caches
      .open(VERSION)
      .then((cache) => cache.match(request, { ignoreVary: true }))
      .then((hit) => hit || fetch(request)),
  )
})
