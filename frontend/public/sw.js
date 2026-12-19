// Only the offline template and icon are stored. Never serve cached results or account data.
const version = 'vektor-offline-2'
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(['/offline.html', '/favicon.svg'])))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith('vektor-offline-') && k !== version).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()))
})
const copy = {
  en: ['You’re offline', 'Check your internet connection and try again.', 'Retry'],
  es: ['Sin conexión', 'Comprueba tu conexión a internet y vuelve a intentarlo.', 'Volver a intentar'],
  fr: ['Hors connexion', 'Vérifiez votre connexion Internet et réessayez.', 'Réessayer'],
}
async function offline(url) {
  const template = await (await caches.open(version)).match('/offline.html')
  if (!template) return Response.error()
  const lang = url.pathname.split('/')[1]
  let html = await template.text()
  if (Object.hasOwn(copy, lang)) {
    const [title, message, action] = copy[lang]
    html = html.replace('pt-BR',lang).replace('Sem conexão',title)
      .replace('Verifique sua internet e tente novamente.', message).replace('Tentar novamente',action)
  }
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => offline(url)))
  } else if (url.pathname === '/favicon.svg') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/favicon.svg')))
  }
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const path = event.notification.data?.path
  if (typeof path === 'string' && /^\/(?:en\/|fr\/|es\/)?mma$/.test(path)) {
    event.waitUntil(self.clients.openWindow(path))
  }
})
