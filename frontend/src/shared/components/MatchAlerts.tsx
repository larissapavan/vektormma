import { useEffect, useState, useSyncExternalStore } from 'react'
import { Bell } from 'lucide-react'
import { L, langPath, uiLang } from '../../i18n/lang'
import { watchedChanges, unread, useWatch, type Entry } from '../data/watch'
import { useSpoilers } from '../hooks/useSpoilers'

const key = 'vektor:alerts:v1'
function subscribe(changed: () => void) {
  window.addEventListener('storage', changed)
  window.addEventListener(key, changed)
  return () => {
    window.removeEventListener('storage', changed)
    window.removeEventListener(key, changed)
  }
}
function read() {
  try {
    return localStorage.getItem(key) || ''
  } catch {
    return ''
  }
}
export function AlertSwitch({ lang }: { lang: string }) {
  const active = useSyncExternalStore(subscribe, read, () => '')
  const [error, fail] = useState(false)
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return null
  async function change() {
    try {
      if (active) localStorage.removeItem(key)
      else {
        if ((await Notification.requestPermission()) !== 'granted') throw Error()
        if (!(await navigator.serviceWorker.getRegistration())) throw Error()
        localStorage.setItem(key, new Date().toISOString())
      }
      fail(false)
      window.dispatchEvent(new Event(key))
    } catch {
      fail(true)
    }
  }
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3">
        <Bell className="inline size-4" />{' '}
        {L(lang, 'Avisos de lutas', 'Fight alerts', 'Alertes de combat', 'Avisos de peleas')}
      </summary>
      <p>
        {L(
          lang,
          'Com o site aberto, receba avisos de novas lutas e mudanças dos atletas e ligas que você segue.',
          'While the site is open, get alerts for new bouts and changes involving fighters and leagues you follow.',
          'Site ouvert, recevez les nouveautés des athlètes et organisations suivis.',
          'Con el sitio abierto, recibe novedades de peleadores y ligas que sigues.',
        )}
      </p>
      <button className="ghost-action my-2 px-4" aria-pressed={!!active} onClick={change}>
        {active
          ? L(lang, 'Desativar', 'Disable', 'Désactiver', 'Desactivar')
          : L(lang, 'Ativar avisos', 'Enable alerts', 'Activer les alertes', 'Activar avisos')}
      </button>
      {error && (
        <p role="alert">
          {L(
            lang,
            'Verifique as permissões do navegador.',
            'Check browser permissions.',
            'Vérifiez les autorisations.',
            'Revisa los permisos.',
          )}
        </p>
      )}
    </details>
  )
}
function Poll({ lang }: { lang: string }) {
  const { matched } = useWatch()
  const hidden = useSpoilers()
  const saved = JSON.stringify(matched)
  useEffect(() => {
    if (!Object.keys(JSON.parse(saved)).length) return
    let live = true
    async function check() {
      const since = read()
      if (!since || Notification.permission !== 'granted') return
      const r = await fetch('/mma-updates.json', { cache: 'no-cache' })
      if (!r.ok) return
      const data = (await r.json()) as {
        feed: Entry[]
        timeline?: string[][]
        changes?: Entry[]
        seen: Record<string, string>
      }
      const items = unread([...data.feed, ...(data.changes ?? [])], data.seen, JSON.parse(saved), since).filter(
        (e) => !hidden || e[2] !== 'ranking',
      )
      const updates = watchedChanges(data.timeline ?? [], JSON.parse(saved), since)
      const count = items.length + updates.length
      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration || !live || since !== read() || !count) return
      await registration.showNotification('Vektor MMA · ' + count, {
        body: L(
          lang,
          'Novidades dos seus favoritos',
          'Updates from your favorites',
          'Nouveautés de vos favoris',
          'Novedades de tus favoritos',
        ),
        tag: 'vektor-follow',
        icon: '/favicon.png',
        data: { path: langPath(uiLang(lang), '/mma') },
      })
      if (live && since === read()) localStorage.setItem(key, new Date().toISOString())
    }
    let requesting = false
    const poll = () => {
      if (document.visibilityState !== 'visible' || requesting) return
      requesting = true
      void check().catch(() => {}).finally(() => { requesting = false })
    }
    poll()
    const timer = setInterval(poll, 300000)
    window.addEventListener('online', poll)
    document.addEventListener('visibilitychange', poll)
    return () => {
      live = false
      window.removeEventListener('online', poll)
      document.removeEventListener('visibilitychange', poll)
      clearInterval(timer)
    }
  }, [lang, saved, hidden])
  return null
}
export function MatchAlerts({ lang }: { lang: string }) {
  const active = useSyncExternalStore(subscribe, read, () => '')
  return active && 'Notification' in window && 'serviceWorker' in navigator ? <Poll lang={lang} /> : null
}
