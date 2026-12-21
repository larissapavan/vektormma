import { ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L, localeTag } from '../i18n/lang'
import type { MmaAgendaEvent, ResultEvent } from '../shared/types/api'
import { getMmaAgenda } from '../shared/services/api'
import { useUpdates } from '../shared/data/watch'
import { ORGS, type OrgId } from '../shared/data/orgs'
import { resultCardPath } from './landing/landingNews'
import { getDivisionName } from '../shared/data/divisions'

function useLabels() {
  const {
    i18n: { language: l },
  } = useTranslation()
  return {
    l,
    t: (...args: [string, string, string, string]) => L(l, ...args),
    date: (day: string) =>
      new Date(day + 'T12:00:00').toLocaleDateString(localeTag(l), { month: 'short', day: 'numeric' }),
  }
}
export function ScheduleRail() {
  const { t, date } = useLabels()
  const updates = useUpdates()
  const [events, set] = useState<MmaAgendaEvent[]>([])
  const [org, choose] = useState('')
  const [showAll, expand] = useState(false)
  useEffect(() => {
    const c = new AbortController()
    getMmaAgenda({ upcoming: true, limit: 40 }, c.signal)
      .then((d) => {
        if (!c.signal.aborted) set(d.events.filter((e) => e.date))
      })
      .catch(() => {})
    return () => c.abort()
  }, [])
  if (!events.length) return null
  const labels = [...new Set(events.map((e) => e.org))]
  const selected = events.filter(e => !org || e.org === org)
  const title = t('Próximos eventos', 'Upcoming events', 'Prochains événements', 'Próximos eventos')
  return (
    <section className="dispatch" aria-label={title}>
      <div className="edition-line">
        <h2>{title}</h2>
        <select
          aria-label={t('Filtrar eventos', 'Filter events', 'Filtrer les événements', 'Filtrar eventos')}
          value={org}
          onChange={(e) => { choose(e.target.value); expand(false) }}
        >
          <option value="">{t('Todas', 'All', 'Toutes', 'Todas')}</option>
          {labels.map((o) => (
            <option key={o} value={o}>
              {ORGS[o as OrgId]?.shortName || o}
            </option>
          ))}
        </select>
      </div>
      <div className="schedule-rail" key={org}>
        {(showAll ? selected : selected.slice(0, 6))
          .map((e) => {
            const info = (
              <>
                <small>
                  <time>{date(e.date!)}</time> · {e.promotion_label || ORGS[e.org as OrgId]?.shortName || e.org}
                </small>
                <strong>{e.name}</strong>
              </>
            )
            return e.path.startsWith('https://') ? (
              <a key={e.path} href={e.path}>
                {info}
              </a>
            ) : (
              <Link key={e.org + e.id} to={e.path}>
                {info}
              </Link>
            )
          })}
      </div>
      {selected.length > 6 && <button type="button" className="min-h-11 text-sm font-semibold underline underline-offset-4" aria-expanded={showAll} onClick={() => expand(!showAll)}>
        {showAll ? t('Mostrar menos','Show less','Voir moins','Ver menos') : t('Mostrar todos','Show all','Tout afficher','Mostrar todos') + ' (' + selected.length + ')'}
      </button>}
      <details className="source-note">
        <summary>
          {t('Fontes e datas de coleta', 'Sources and checks', 'Sources et vérifications', 'Fuentes y fechas')}
        </summary>
        {labels
          .filter((id) => !org || org === id)
          .map((id) => {
            const o = ORGS[id as OrgId]
            return (
              o && (
                <p key={id}>
                  <a href={o.sourceUrl} target="_blank" rel="noreferrer">
                    {o.shortName} · {o.sourceName} <ArrowUpRight size={15} className="inline" aria-hidden="true" />
                  </a>{' '}
                  · {updates?.info[id] || '—'}
                </p>
              )
            )
          })}
      </details>
    </section>
  )
}

export function NewsDesk({ results }: { results: ResultEvent[] }) {
  const { t, l, date } = useLabels()
  const feed = useUpdates()
  const moves =
    feed?.changes
      ?.filter((e) => e[2] === 'ranking')
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 3) || []
  return (
    <section className="edition-news">
      <div>
        <h2>
          <Link to="/live">{t('Últimos cards', 'Latest cards', 'Dernières cartes', 'Últimas carteleras')} <ArrowUpRight size={15} className="inline" aria-hidden="true" /></Link>
        </h2>
        {results.slice(0, 3).map((e) => (
          <Link key={e.org_id + e.name + e.date} to={resultCardPath(e)}>
            <small>
              {date(e.date)} · {e.org_name}
            </small>
            <strong>{e.name}</strong>
            <span>
              {e.decided}/{e.total}
            </span>
          </Link>
        ))}
        {!results.length && (
          <small>{t('Consultar a central', 'Open results desk', 'Voir les résultats', 'Ver resultados')}</small>
        )}
      </div>
      <div>
        <h2>
          <Link to="/movements">
            {t('Mudanças no ranking', 'Ranking changes', 'Évolution du classement', 'Cambios en el ranking')} <ArrowUpRight size={15} className="inline" aria-hidden="true" />
          </Link>
        </h2>
        {moves.map(([day, o, , n, d]) => {
          const series = feed?.history[[o, n, d].join('|')] || []
          const at = series.findIndex((p) => p[0] === day)
          const pos = (x: string) => (x === '0' ? t('Título', 'Title', 'Titre', 'Título') : '#' + x)
          return (
            <Link key={day + o + n + d} to="/movements">
              <small>
                {date(day)} · {o.toUpperCase()} · {getDivisionName(d, l)}
              </small>
              <strong>{n}</strong>
              <span>{at > 0 ? pos(series[at - 1][1]) + ' → ' + pos(series[at][1]) : <ArrowUpRight size={15} aria-hidden="true" />}</span>
            </Link>
          )
        })}
        {!moves.length && (
          <Link to="/rankings">
            {t('Consultar categorias', 'View divisions', 'Voir les catégories', 'Ver categorías')}
          </Link>
        )}
      </div>
    </section>
  )
}
