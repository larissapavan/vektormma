import { ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../../i18n/lang'
import { apiBaseURL } from '../../shared/services/apiBase'
import { getUpcomingPicks } from '../../shared/services/api'
import type { UpcomingPick } from '../../shared/types/api'
import { formatProbability } from '../../shared/data/probability'
import { fightPath } from '../../seo/athletes'

export function Spotlight({ code, today }: { code: string; today: string }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [rise, set] = useState<{ name: string; gain: number }>()
  const [favorites, setFavorites] = useState<UpcomingPick[]>([])
  const [fight, pick] = useState<UpcomingPick>()
  useEffect(() => {
    const c = new AbortController()
    fetch(apiBaseURL + '/explorer?org=rising', { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((rows: Record<string, { name: string; gain: number }>) => set(rows[code.toLowerCase()] ?? rows.all))
      .catch(() => {})
    getUpcomingPicks()
      .then((items) => {
        if (c.signal.aborted) return
        const available = items
          .filter((f) => f.event_date && f.event_date >= today)
          .sort((a, b) => a.event_date!.localeCompare(b.event_date!))
        const next = available[0]
        const week = available.filter(
          (f) => Date.parse(f.event_date!) - Date.parse(next.event_date!) < 7 * 86400000 && f.data_level !== 'thin',
        )
        const ranked = week.sort((a, b) => a.probability - b.probability)
        pick(ranked[0])
        setFavorites(
          ranked
            .filter((f) => f.event_name === next.event_name && f !== ranked[0])
            .reverse()
            .slice(0, 3),
        )
      })
      .catch(() => {})
    return () => c.abort()
  }, [code, today])
  return (
    <div>
      <section className="vx-strip">
        <Link to="/explore">
          <small>Vektor Rating</small>
          <strong>
            {L(
              l,
              'Classificação dos atletas',
              'Athlete ratings',
              'Classement des athlètes',
              'Clasificación de atletas',
            )}{' '}
            <ArrowUpRight className="inline size-4" aria-hidden="true" />
          </strong>
        </Link>
        <Link to="/explore?tab=talent">
          <small>Vektor Momentum · UFC</small>
          <strong>
            {rise ? rise.name + ' · +' + rise.gain : L(l, 'Talentos', 'Prospects', 'Espoirs', 'Talentos')}
          </strong>
        </Link>
        {fight ? (
          <Link to={fightPath(fight.fighter_1, fight.fighter_2)}>
            <small>
              {L(l, 'Mais equilibrada · UFC', 'Closest matchup · UFC', 'Duel serré · UFC', 'Más pareja · UFC')}
            </small>
            <strong>
              {fight.fighter_1} × {fight.fighter_2}
            </strong>
          </Link>
        ) : (
          <Link to="/explore?tab=map">
            <small>MMA</small>
            <strong>{L(l, 'Mapa mundial', 'World map', 'Carte mondiale', 'Mapa mundial')}</strong>
          </Link>
        )}
      </section>
      {favorites.length > 0 && (
        <section className="week-favorites">
          <h2>
            {L(
              l,
              'Favoritos do próximo card',
              'Next card favorites',
              'Favoris de la prochaine carte',
              'Favoritos de la próxima cartelera',
            )}
          </h2>
          {favorites.map((f) => (
            <Link key={f.fighter_1 + f.fighter_2} to={fightPath(f.fighter_1, f.fighter_2)}>
              {f.predicted_winner} <b>{formatProbability(f.probability)}</b>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
}
