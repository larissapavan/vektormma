import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../../i18n/lang'
import { useUpdates } from '../data/watch'
import { useSpoilers } from '../hooks/useSpoilers'

const visits = 'vektor:session-profiles'
function recent(): [string, string][] {
  try {
    const entries = JSON.parse(sessionStorage.getItem(visits) || '[]')
    return entries
      .filter(
        (v: unknown) =>
          Array.isArray(v) && typeof v[1] === 'string' && typeof v[0] === 'string' && /^[a-z0-9-]+$/.test(v[0]),
      )
      .slice(0, 8)
  } catch {
    return []
  }
}
export function useVisit(slug: string, name: string) {
  useEffect(() => {
    try {
      sessionStorage.setItem(
        visits,
        JSON.stringify([[slug, name], ...recent().filter(([id]) => id !== slug)].slice(0, 8)),
      )
    } catch {
      /* Storage is optional. */
    }
  }, [slug, name])
}
export function RecentVisits() {
  const [items, set] = useState(recent)
  const {
    i18n: { language: l },
  } = useTranslation()
  if (!items.length) return null
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl">
          {L(
            l,
            'Perfis vistos nesta sessão',
            'Profiles viewed this session',
            'Profils consultés pendant cette session',
            'Perfiles vistos en esta sesión',
          )}
        </h2>
        <button
          className="min-h-11 text-sm underline"
          onClick={() => {
            set([])
            try {
              sessionStorage.removeItem(visits)
            } catch {
              /* unavailable */
            }
          }}
        >
          {L(l, 'Limpar', 'Clear', 'Effacer', 'Borrar')}
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map(([id, name]) => (
          <Link key={id} className="ghost-action px-3" to={'/fighters/' + id}>
            {name}
          </Link>
        ))}
      </div>
    </section>
  )
}

export function Countdown({ start }: { start: string }) {
  const [now, set] = useState(Date.now)
  const {
    i18n: { language: l },
  } = useTranslation()
  useEffect(() => {
    const timer = setInterval(() => set(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [])
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    const today = new Date(now).toLocaleDateString('sv-SE')
    const days = Math.round((Date.parse(start) - Date.parse(today)) / 86400000)
    if (!(days >= 0)) return null
    return (
      <span className="ml-2 text-sm font-bold">
        {days === 0
          ? L(l, 'Hoje', 'Today', 'Aujourd’hui', 'Hoy')
          : new Intl.RelativeTimeFormat(l, { numeric: 'auto' }).format(days, 'day')}
      </span>
    )
  }
  const minutes = Math.ceil((Date.parse(start) - now) / 60000)
  if (!(minutes > 0)) return null
  return (
    <span className="ml-2 inline-block rounded bg-[var(--ink)] px-2 py-1 text-xs font-bold tabular-nums text-[var(--panel)]">
      {L(l, 'Começa em', 'Starts in', 'Début dans', 'Empieza en')}{' '}
      {minutes >= 1440 ? Math.floor(minutes / 1440) + L(l, ' d ', ' d ', ' j ', ' d ') : ''}
      {Math.floor(minutes / 60) % 24} h {minutes % 60} min
    </span>
  )
}
export function Changes({ org, date, name }: { org: string; date?: string | null; name: string }) {
  const updates = useUpdates()
  const {
    i18n: { language: l },
  } = useTranslation()
  const hidden = useSpoilers()
  if (hidden || !date) return null
  const changes =
    updates?.feed.filter(
      ([d, o, k, , detail]) =>
        d === date &&
        o === org &&
        (k === 'replacement' || (k === 'cancelled' && (name.includes(detail) || detail.includes(name)))),
    ) ?? []
  const entries = (updates?.timeline ?? [])
    .filter((x) => x[1] === org && x[2] === date && x[3] === name)
    .sort((a, b) => b[0].localeCompare(a[0]))
  const labels: Record<string, string> = {
    added: L(l, 'Luta registrada', 'Bout listed', 'Combat enregistré', 'Pelea registrada'),
    removed: L(
      l,
      'Ausente da fonte · em revisão',
      'Missing from source · under review',
      'Absence à vérifier',
      'Ausente de la fuente · en revisión',
    ),
    replacement: L(
      l,
      'Possível substituição',
      'Potential replacement',
      'Remplacement possible',
      'Posible sustitución',
    ),
    time: L(l, 'Horário', 'Time', 'Horaire', 'Horario'),
    weight: L(l, 'Categoria', 'Division', 'Catégorie', 'Categoría'),
    order: L(l, 'Ordem no card', 'Bout order', 'Ordre des combats', 'Orden del evento'),
    segment: L(l, 'Parte do card', 'Card section', 'Partie de la carte', 'Sección del evento'),
  }
  if (!changes.length && !entries.length) return null
  return (
    <div className="border-l-2 border-[var(--gold)] pl-2 text-sm">
      {!!entries.length && (
        <details className="ops">
          <summary>
            {L(l, 'Alterações no card', 'Card changes', 'Modifications de la carte', 'Cambios en la cartelera')}
          </summary>
          {entries.map(([at, , , , kind, pair, detail, source], i) => (
            <p key={i}>
              <small>
                {at.slice(0, 10)} ·{' '}
                {source.startsWith('https://') ? (
                  <a target="_blank" rel="noreferrer" href={source}>
                    {org.toUpperCase()} ↗
                  </a>
                ) : (
                  source
                )}
              </small>
              <b>{labels[kind]}</b> · {pair} {detail}
            </p>
          ))}
        </details>
      )}
      {changes.map(([, , k, p, detail]) => (
        <p key={k + p}>
          <small>
            {updates?.seen[[org, k, date, p].join('|')]?.slice(0, 10)}{' '}
            {updates?.sources?.[[org, date, k, p].join('|')]?.startsWith('https://') && (
              <a href={updates.sources[[org, date, k, p].join('|')]} rel="noreferrer" target="_blank">
                {L(l, 'Fonte', 'Source', 'Source', 'Fuente')} ↗
              </a>
            )}
          </small>
          <strong>
            {k === 'replacement'
              ? L(l, 'Substituição', 'Replacement', 'Remplacement', 'Sustitución')
              : L(l, 'Luta cancelada', 'Cancelled fight', 'Combat annulé', 'Pelea cancelada')}
          </strong>{' '}
          · {p}
          {k === 'replacement' ? ' · ' + detail : ''}
        </p>
      ))}
    </div>
  )
}
