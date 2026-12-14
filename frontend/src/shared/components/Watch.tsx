import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Star } from 'lucide-react'
import { L } from '../../i18n/lang'
import { orgFromPathname, orgPath, type OrgSection } from '../data/orgs'
import { unread, useUpdates, useWatch } from '../data/watch'
import { getDivisionName } from '../data/divisions'
import { findPerson, useDirectory } from '../data/unified'
import { useSpoilers } from '../hooks/useSpoilers'
import type { FightRecord } from '../types/api'

export function Follow({ id }: { id: string }) {
  const { matched: saved, toggle } = useWatch()
  const [error, setError] = useState(false)
  const {
    i18n: { language: l },
  } = useTranslation()
  return (
    <button
      type="button"
      aria-pressed={!!saved[id]}
      className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold transition-colors hover:text-[var(--gold)]"
      onClick={() => {
        try {
          toggle(id)
          setError(false)
        } catch {
          setError(true)
        }
      }}
    >
      <Star size={16} fill={saved[id] ? 'currentColor' : 'none'} />
      {error
        ? L(l, 'Falha ao salvar', 'Save failed', 'Échec', 'Error al guardar')
        : saved[id]
          ? L(l, 'Seguindo', 'Following', 'Suivi', 'Siguiendo')
          : L(l, 'Seguir', 'Follow', 'Suivre', 'Seguir')}
    </button>
  )
}

const accents: Record<string, string> = {
  ufc: '#dc303a',
  pfl: '#3277ca',
  one: '#bf963e',
  bellator: '#b63249',
  ksw: '#149698',
  rizin: '#d04177',
  oktagon: '#ecb027',
  invicta: '#855cbe',
  lfa: '#4770de',
  'jungle-fight': '#269366',
  'cage-warriors': '#ea792b',
}
export function OrgNav() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/fighters/')) return null
  const org = orgFromPathname(pathname)
  if (
    !org.basePath &&
    !/^\/(home|events|results|rankings|champions|fighters|gyms|record-book|athlete)(\/|$)/.test(pathname)
  )
    return null
  return <NavTabs path={pathname} />
}

function NavTabs({ path }: { path: string }) {
  const org = orgFromPathname(path)
  const data = useUpdates()
  const {
    i18n: { language: l },
  } = useTranslation()
  const updated = data?.info[org.id]
  const tabs: [OrgSection | undefined, string][] = [
    [undefined, org.shortName],
    ['events', L(l, 'Eventos', 'Events', 'Événements', 'Eventos')],
    ['fighters', L(l, 'Lutadores', 'Fighters', 'Combattants', 'Peleadores')],
  ]
  if (org.hasRankings) tabs.push(['rankings', L(l, 'Rankings', 'Rankings', 'Classements', 'Clasificaciones')])
  if (org.hasChampions) tabs.push(['champions', L(l, 'Campeões', 'Champions', 'Champions', 'Campeones')])
  tabs.push(['gyms', L(l, 'Academias', 'Gyms', 'Salles', 'Gimnasios')])
  return (
    <nav
      aria-label={org.shortName}
      style={{ borderTopColor: accents[org.id] }}
      className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-x-3 border-t-[3px] border-b border-[var(--rule)]"
    >
      <div className="flex max-w-full flex-wrap gap-x-3 text-xs sm:gap-x-4 sm:text-sm font-semibold">
        {tabs.map(([section, title]) => {
          const url = orgPath(org, section)
          const active =
            path === url || path.startsWith(url + '/') || (section === 'events' && path === '/results')
          return (
            <Link
              key={url}
              aria-label={section ? title + ' · ' + org.shortName : undefined}
              to={url}
              aria-current={active ? 'page' : undefined}
              className="inline-flex min-h-11 shrink-0 items-center border-b-2 border-transparent text-[var(--muted)] transition-colors hover:text-[var(--ink)] aria-[current=page]:border-current aria-[current=page]:text-[var(--ink)]"
            >
              {title}
            </Link>
          )
        })}
      </div>
      <div className="flex items-center gap-3">
        {updated && (
          <small className="text-[var(--muted)]">
            {L(l, 'Coleta', 'Last sync', 'Collecte', 'Actualización')} ·{' '}
            {new Date(updated + 'T12:00:00Z').toLocaleDateString(l, { timeZone: 'UTC' })}
          </small>
        )}
        <Follow id={org.id} />
      </div>
      <Notices />
    </nav>
  )
}

export function CareerBrief({ name, org, fights = [] }: { name: string; org: string; fights?: FightRecord[] }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const hidden = useSpoilers()
  const person = findPerson(useDirectory(), org, name)
  const ordered = fights
    .filter((f) => f.date && (f.result || f.method || f.outcome))
    .sort((a, b) => b.date!.localeCompare(a.date!))
  const divisions = ordered
    .flatMap((f) => (f.weight_class ? [getDivisionName(f.weight_class, l)] : []))
    .filter((d, i, all) => d !== all[i - 1])
    .reverse()
  const opponents = new Set(ordered.map((f) => f.opponent))
  const rematches = [...opponents].filter((n) => ordered.filter((f) => f.opponent === n).length > 1)
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-4 border-y border-[var(--rule)] py-1 text-sm">
      <Follow id={org + '|' + name} />
      {person && (
        <Link
          to={'/fighters/' + person[0]}
          className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
        >
          {L(l, 'Perfil unificado', 'Unified profile', 'Profil unifié', 'Perfil unificado')} ·{' '}
          {Object.keys(person[1].names)
            .map((id) => id.toUpperCase())
            .join(' / ')}{' '}
          ↗
        </Link>
      )}
      {!hidden && ordered.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-2 text-[var(--muted)]">
            {L(l, 'Mais recentes', 'Latest bouts', 'Derniers combats', 'Últimos combates')}
          </span>
          {ordered.slice(0, 5).map((f, i) => (
            <span
              key={i}
              title={f.opponent + ' · ' + f.date}
              className={
                'grid size-7 place-items-center rounded text-xs font-bold ' +
                (f.result === 'win'
                  ? 'bg-emerald-800 text-white'
                  : f.result === 'loss'
                    ? 'bg-red-800 text-white'
                    : 'bg-[var(--avatar-bg)]')
              }
            >
              {f.result === 'win'
                ? L(l, 'V', 'W', 'V', 'V')
                : f.result === 'loss'
                  ? L(l, 'D', 'L', 'D', 'D')
                  : /draw/i.test(f.outcome || f.method || '')
                    ? L(l, 'E', 'D', 'N', 'E')
                    : /no.?contest|^nc$/i.test(f.outcome || f.method || '')
                      ? 'NC'
                      : '–'}
            </span>
          ))}
        </div>
      )}
      {(divisions.length > 1 || rematches.length > 0) && (
        <details className="basis-full pb-2">
          <summary className="cursor-pointer py-2 font-semibold">
            {L(l, 'Trajetória', 'Career details', 'Parcours', 'Trayectoria')}
          </summary>
          {divisions.length > 1 && <p>{divisions.join(' → ')}</p>}
          {rematches.map((n) => (
            <p key={n}>
              <b>{n}</b> ·{' '}
              {ordered
                .filter((f) => f.opponent === n)
                .map((f) => f.date)
                .join(' · ')}
            </p>
          ))}
        </details>
      )}
    </section>
  )
}

export function Notices() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const { matched: saved } = useWatch()
  const data = useUpdates()
  const key = 'vektor:following-read'
  const [read, setRead] = useState(() => localStorage.getItem(key) || '')
  const hidden = useSpoilers()
  const news = data?.seen
    ? unread([...data.feed, ...(data.changes ?? [])], data.seen, saved, read).filter(
        (e) => !hidden || e[2] !== 'ranking',
      )
    : []
  const labels: Record<string, string> = {
    bout: L(l, 'Nova luta', 'New fight', 'Nouveau combat', 'Nueva pelea'),
    cancelled: L(l, 'Luta cancelada', 'Fight cancelled', 'Combat annulé', 'Pelea cancelada'),
    ranking: L(l, 'Ranking atualizado', 'Ranking updated', 'Classement mis à jour', 'Clasificación actualizada'),
    replacement: L(l, 'Substituição', 'Replacement', 'Remplacement', 'Sustitución'),
  }
  if (!news.length) return null
  return (
    <details className="basis-full rounded-md bg-[var(--panel)] px-3 py-2 text-sm">
      <summary className="cursor-pointer font-semibold">
        {L(l, 'Novidades', 'Updates', 'Actualités', 'Novedades')} ({news.length})
      </summary>
      {news.map(([date, org, kind, name, event]) => (
        <Link
          className="block py-2 hover:underline"
          to={orgPath(org, kind === 'ranking' ? 'rankings' : 'events')}
          key={org + date + kind + name + event}
        >
          {labels[kind]} · {name} · {event}
        </Link>
      ))}
      <button
        className="ghost-action px-2"
        onClick={() => {
          const at = new Date().toISOString()
          setRead(at)
          localStorage.setItem(key, at)
        }}
      >
        {L(l, 'Marcar como lidas', 'Mark as read', 'Marquer comme lus', 'Marcar como leídas')}
      </button>
    </details>
  )
}

export function LatestCard() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const data = useUpdates()
  const latest = data?.latest?.ufc
  if (!latest) return null
  return (
    <Link
      className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--rule)] py-4 hover:underline"
      to="/results"
    >
      <span className="text-sm text-[var(--muted)]">
        {L(l, 'Últimos resultados', 'Latest results', 'Derniers résultats', 'Últimos resultados')} ·{' '}
        {new Date(latest[0] + 'T12:00:00Z').toLocaleDateString(l, { timeZone: 'UTC' })}
      </span>
      <strong>{latest[1]} →</strong>
    </Link>
  )
}
