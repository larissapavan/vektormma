import { ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../../i18n/lang'
import { apiBaseURL } from '../../shared/services/apiBase'
import { getUpcomingPicks } from '../../shared/services/api'
import type { UpcomingPick } from '../../shared/types/api'
import { fightPath } from '../../seo/athletes'

export function Spotlight({ code, today }: { code: string; today: string }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [rise, set] = useState<{ name: string; gain: number }>()
  const [fight, pick] = useState<UpcomingPick>()
  useEffect(() => {
    const c = new AbortController()
    fetch(apiBaseURL + '/explorer?org=rising', { signal: c.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((rows: Record<string, { name: string; gain: number }>) => set(rows[code.toLowerCase()] ?? rows.all))
      .catch(() => {})
    getUpcomingPicks()
      .then((items) => {
        const available = items.filter((f) => f.event_date && f.event_date >= today)
        if (!c.signal.aborted)
          pick(
            available.sort(
              (a, b) => Math.abs(a.fighter_1_probability - 0.5) - Math.abs(b.fighter_1_probability - 0.5),
            )[0],
          )
      })
      .catch(() => {})
    return () => c.abort()
  }, [code, today])
  return (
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
        <small>{L(l, 'Em ascensão', 'Rising', 'En progression', 'En ascenso')}</small>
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
  )
}
