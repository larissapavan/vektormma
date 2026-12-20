// Only the public schedule, offline template and icon are stored.
const version = 'vektor-offline-4'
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
  const snapshot = await (await caches.open(version)).match('/offline-agenda.json')
  if (snapshot) {
    const {at, events} = await snapshot.json()
    const label = ({en:'Saved schedule · may change',fr:'Calendrier enregistré · sous réserve',es:'Agenda guardada · sujeta a cambios'})[lang] || 'Agenda salva · sujeita a alterações'
    const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    const list = events.map(x=>'<p>'+escape(x)+'</p>').join('')
    html = html.replace('</main>', () => '<section><h2>'+label+'</h2><small>'+at+'</small>'+list+'</section></main>')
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


async function refreshAgenda() {
  const cache = await caches.open(version)
  const prior = await cache.match('/offline-agenda.json')
  if(prior && Date.now() - Date.parse((await prior.json()).at) < 3600000) return
  const response = await fetch('/mma-updates.json', { credentials:'omit', cache:'no-cache' })
  if(!response.ok) return
  const {cards} = await response.json()
  const at = new Date().toISOString()
  const events = [...new Set(Object.entries(cards).flatMap(([id,row])=>{
    const day=id.split('|')[1]
    return day >= at.slice(0,10) && row.event ? [day+' · '+row.event] : []
  }))].sort().slice(0,10)
  await cache.put('/offline-agenda.json', new Response(JSON.stringify({at,events})))
}
self.addEventListener('periodicsync',event=>{
  if(event.tag==='vektor-agenda') event.waitUntil(refreshAgenda())
})
self.addEventListener('message',event=>{
  if(event.data==='refresh-agenda') event.waitUntil(refreshAgenda().catch(()=>{}))
})
