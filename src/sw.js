/*
 * Funcionamiento sin conexión.
 *
 * Al instalarse guarda todos los archivos de la app (la lista y la versión las
 * escribe vite.config.ts al compilar). Después sirve siempre desde el
 * dispositivo; una versión nueva se descarga en segundo plano y se usa la
 * próxima vez que se abre la app.
 */
const VERSION = '__VERSION__'
const FILES = __FILES__
const CACHE = `tabique-${VERSION}`

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tabique-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const page = request.mode === 'navigate'
  e.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(page ? './' : request, { ignoreSearch: true, ignoreVary: true }))
      .then((hit) => hit || fetch(request))
  )
})
