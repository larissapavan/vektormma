import { Peak } from './Peak'
import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import { useUpdates } from '../shared/data/watch'
import { apiBaseURL } from '../shared/services/apiBase'
import type { GymDetail } from '../shared/types/api'
import { ORGS, type OrgId } from '../shared/data/orgs'

export function useStats<T>(path: string) {
  const [value, set] = useState<{ path: string; data: T | null }>()
  useEffect(() => {
    const c = new AbortController()
    fetch(apiBaseURL + path, { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then((data) => set({ path, data }))
      .catch(() => {
        if (!c.signal.aborted) set({ path, data: null })
      })
    return () => c.abort()
  }, [path])
  return value?.path === path ? value.data : undefined
}
type Point = { day: string; age: number | null; win: boolean; score: number; title: boolean; rank: number | null }
export function CareerPair({ a, b }: { a: string; b: string }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const rows = useStats<Point[][]>('/career-comparison?' + new URLSearchParams({ a, b }))
  const [age, choose] = useState('')
  // Keep space for the two collapsed panels while the comparison loads.
  if (rows === undefined) return <div aria-hidden="true" className="h-[165px] border-y border-[var(--rule)]" />
  if (!rows?.[0]?.length || !rows[1]?.length) return null
  const common = Math.min(10, rows[0].length, rows[1].length)
  const ages = Array.from(new Set(rows[0].map((r) => r.age))).filter(
    (n): n is number => n !== null && rows[1].some((r) => r.age === n),
  )
  const sets = rows.map((xs) =>
    age ? xs.filter((x) => x.age !== null && x.age <= Number(age)) : xs.slice(0, common),
  )
  const min = Math.min(...sets.flat().map((r) => r.score)) - 5,
    max = Math.max(...sets.flat().map((r) => r.score)) + 5
  const record = (xs: Point[]) => (xs.length ? xs.filter((r) => r.win).length + ' / ' + xs.length : '—')
  return (
    <>
      <Peak names={[a, b]} rows={rows} />
      <details className="ops">
        <summary>
          {L(
            l,
            'Comparar carreiras no UFC',
            'Compare UFC careers',
            'Comparer les carrières UFC',
            'Comparar carreras en UFC',
          )}
        </summary>
        <select
          aria-label={L(l, 'Fase', 'Stage', 'Étape', 'Etapa')}
          value={age}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">
            {L(
              l,
              'Primeiras lutas decididas',
              'First decided fights',
              'Premiers combats décisifs',
              'Primeras peleas decididas',
            )}{' '}
            · {common}
          </option>
          {ages.map((n) => (
            <option key={n} value={n}>
              {L(l, 'Até os', 'Through age', 'Jusqu’à', 'Hasta los')} {n}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-4">
          {sets.map((xs, i) => (
            <div key={i}>
              <h3>{i ? b : a}</h3>
              <strong>Vektor · {xs.at(-1)?.score ?? '—'}</strong>
              <svg viewBox="0 0 240 80" aria-hidden="true">
                <polyline
                  stroke={i ? '#458be1' : '#ec533e'}
                  strokeWidth="3"
                  fill="none"
                  points={xs
                    .map((x, j) => [
                      4 + (232 * j) / Math.max(1, xs.length - 1),
                      76 - (72 * (x.score - min)) / (max - min),
                    ])
                    .join(' ')}
                />
              </svg>
              {L(l, 'Vitórias', 'Wins', 'Victoires', 'Victorias')} · {record(xs)}
              <br />
              {L(l, 'Pelo título', 'Title fights', 'Pour le titre', 'Por el título')} ·{' '}
              {record(xs.filter((x) => x.title))}
              <br />
              {L(
                l,
                'Contra ranqueados',
                'Against ranked fighters',
                'Contre classés',
                'Contra clasificados',
              )} · {record(xs.filter((x) => x.rank !== null))}
            </div>
          ))}
        </div>
        <small>
          {L(
            l,
            'Vitórias / lutas decididas. Ranking observado nos 30 dias anteriores. Traço indica ausência de amostra.',
            'Wins / decided bouts. Rankings observed in the prior 30 days. A dash means no sample.',
            'Victoires / combats décisifs. Classement observé dans les 30 jours précédents. Tiret si données absentes.',
            'Victorias / peleas decididas. Ranking observado en los 30 días anteriores. Guion si faltan datos.',
          )}
        </small>
      </details>
    </>
  )
}

export function TeamForm({ gym }: { gym: GymDetail }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const stats = useStats<{ wins: number; losses: number; meetings: [string, OrgId, string, string, string][] }>(
    '/team-form/' + encodeURIComponent(gym.slug),
  )
  const [team, choose] = useState('')
  const [limit, more] = useState(10)
  const updates = useUpdates()
  const members = new Set(gym.fighters.map((f) => f.name.replace('✓', '').trim()))
  const next = updates?.feed
    .filter((x) => x[2] === 'bout' && x[3].split(' × ').some((n) => members.has(n)))
    .sort((a, b) => a[0].localeCompare(b[0]))
  if (!stats) return null
  const total = stats.wins + stats.losses
  const meetings = stats.meetings.filter((x) => !team || x[4] === team)
  return (
    <section className="ops">
      <h2>
        {L(l, 'Desempenho da equipe', 'Team performance', 'Résultats de l’équipe', 'Rendimiento del equipo')}
      </h2>
      <strong>
        {gym.fighters.filter((f) => f.is_active).length} {L(l, 'ativos', 'active', 'actifs', 'activos')} ·{' '}
        {total ? Math.round((100 * stats.wins) / total) + '%' : '—'} ({stats.wins} W / {stats.losses} L)
      </strong>
      <small>
        {L(
          l,
          'Últimos 365 dias, todas as organizações. Usamos a equipe cadastrada atualmente.',
          'Last 365 days across promotions. Based on current team listings.',
          '365 derniers jours, toutes organisations. Équipe actuelle.',
          'Últimos 365 días en todas las organizaciones. Equipo actual.',
        )}
      </small>
      {next?.map(([d, o, , pair]) => (
        <p key={d + pair}>
          {d} · {ORGS[o].shortName} · {pair}
        </p>
      ))}
      {!!stats.meetings.length && (
        <details>
          <summary>
            {L(l, 'Confrontos entre academias', 'Gym matchups', 'Duels entre clubs', 'Duelos entre academias')}
          </summary>
          <select
            aria-label={L(l, 'Equipe', 'Team', 'Équipe', 'Equipo')}
            value={team}
            onChange={(e) => {
              choose(e.target.value)
              more(10)
            }}
          >
            <option value="">
              {L(l, 'Todas as equipes', 'All teams', 'Toutes les équipes', 'Todos los equipos')}
            </option>
            {[...new Set(stats.meetings.map((x) => x[4]))].sort().map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          {meetings.slice(0, limit).map(([d, o, w, loser, rival], i) => (
            <p key={i}>
              <small>
                {d} · {ORGS[o].shortName} · {rival}
              </small>
              <b>{w} ✓</b> × {loser}
            </p>
          ))}
          {meetings.length > limit && (
            <button className="ghost-action px-3" onClick={() => more(limit + 10)}>
              {L(l, 'Ver mais', 'More', 'Plus', 'Más')}
            </button>
          )}
        </details>
      )}
    </section>
  )
}
