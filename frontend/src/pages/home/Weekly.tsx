import { Link } from 'react-router-dom'
import { L, localeTag } from '../../i18n/lang'
import { athletePath, fightPath } from '../../seo/athletes'
import { useUpdates } from '../../shared/data/watch'
import { getDivisionName } from '../../shared/data/divisions'
import { formatProbability } from '../../shared/data/probability'
import { useRecentResults } from '../../shared/hooks/useRecentResults'
import { useSpoilers } from '../../shared/hooks/useSpoilers'
import type { EventSummary, UpcomingPick } from '../../shared/types/api'
import './weekly.css'

export function Weekly({
  events,
  next,
  lang,
  pickFor,
}: {
  events: EventSummary[]
  next: EventSummary | null
  lang: string
  pickFor: (e: string, a: string, b: string) => UpcomingPick | undefined
}) {
  const hidden = useSpoilers()
  const start = Date.parse(next?.date ?? '')
  const week = events.filter((e) => e.date && Date.parse(e.date) >= start && Date.parse(e.date) < start + 7 * 86400000)
  const picks = week
    .flatMap((event) =>
      event.fights.flatMap((f) => {
        const pick = pickFor(event.name, f.fighter_1, f.fighter_2)
        return pick && pick.data_level !== 'thin' ? [{ event, f, pick }] : []
      }),
    )
    .sort((a, b) => a.pick.probability - b.pick.probability)
  const closest = picks[0]
  const favorites = picks
    .filter((p) => p.event === next && p !== closest)
    .reverse()
    .slice(0, 3)
  return (
    <div className="weekly">
      {closest && (
        <section>
          <h2>
            {L(
              lang,
              'Mais equilibrada da semana do evento',
              'Closest fight of event week',
              'Duel le plus serré de la semaine',
              'Pelea más pareja de la semana del evento',
            )}
          </h2>
          <Link to={fightPath(closest.f.fighter_1, closest.f.fighter_2, closest.event.slug ?? undefined)}>
            {closest.f.fighter_1} vs. {closest.f.fighter_2}{' '}
            <b>
              {formatProbability(closest.pick.probability)} · {closest.pick.predicted_winner}
            </b>
          </Link>
          {favorites.length > 0 && (
            <h3>
              {L(
                lang,
                'Favoritos do próximo card',
                'Next card favorites',
                'Favoris de la prochaine carte',
                'Favoritos de la próxima cartelera',
              )}
            </h3>
          )}
          {favorites.map(({ event, f, pick }) => (
            <Link key={f.fighter_1 + f.fighter_2} to={fightPath(f.fighter_1, f.fighter_2, event.slug ?? undefined)}>
              {pick.predicted_winner}
              <b>{formatProbability(pick.probability)}</b>
            </Link>
          ))}
        </section>
      )}
      {!hidden && <News lang={lang} />}
    </div>
  )
}

function News({ lang }: { lang: string }) {
  const updates = useUpdates()
  const { data } = useRecentResults(30)
  const latest = data?.events
    .filter((e) => e.org_id === 'ufc' && e.decided)
    .sort((a, b) => b.date.localeCompare(a.date))[0]
  const moves = Object.entries(updates?.history ?? {})
    .flatMap(([key, h]) => {
      const [org, name, division] = key.split('|')
      if (org !== 'ufc' || h.length < 2) return []
      const [date, v] = h[h.length - 1]
      const before = Number(h[h.length - 2][1]),
        rank = Number(v)
      return before > 0 && rank > 0 && rank !== before ? [{ key, name, division, date, before, rank }] : []
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.before - b.rank - (a.before - a.rank))
  const risers = moves.filter((m) => m.rank < m.before).slice(0, 3)
  const shortDate = (d: string) =>
    new Date(d + 'T12:00:00').toLocaleDateString(localeTag(lang), { day: 'numeric', month: 'short' })
  const line = (m: (typeof moves)[number]) => (
    <Link key={m.key} to={athletePath(m.name)}>
      <span>
        {m.name}
        <small>
          {getDivisionName(m.division, lang)} · {shortDate(m.date)}
        </small>
      </span>
      <b>
        #{m.before} → #{m.rank}
      </b>
    </Link>
  )
  return (
    <>
      {!!moves.length && (
        <section>
          <h2>
            {L(
              lang,
              'Movimentações no ranking',
              'Ranking moves',
              'Évolution du classement',
              'Cambios en la clasificación',
            )}
          </h2>
          {moves
            .filter((m) => !risers.includes(m))
            .slice(0, 2)
            .map(line)}
          {!!risers.length && <h3>{L(lang, 'Em ascensão', 'On the rise', 'En progression', 'En ascenso')}</h3>}
          {risers.map(line)}
        </section>
      )}
      {latest && (
        <section>
          <h2>{L(lang, 'Resultados recentes', 'Recent results', 'Résultats récents', 'Resultados recientes')}</h2>
          <small>{latest.name}</small>
          {latest.fights
            .filter((f) => f.outcome === 'win' && f.winner)
            .slice(0, 3)
            .map((f) => (
              <Link
                key={f.fighter_1 + f.fighter_2}
                to={latest.slug ? fightPath(f.fighter_1, f.fighter_2, latest.slug) : '/results'}
              >
                <span>
                  <strong>{f.winner}</strong>
                  <small>vs. {f.winner === f.fighter_1 ? f.fighter_2 : f.fighter_1}</small>
                </span>
                <b>{f.method}</b>
              </Link>
            ))}
        </section>
      )}
    </>
  )
}
