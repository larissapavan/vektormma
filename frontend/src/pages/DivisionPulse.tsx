import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { L, localeTag } from '../i18n/lang'
import { useUpdates } from '../shared/data/watch'
import { divisionPath } from '../seo/division'
import { getDivisionName } from '../shared/data/divisions'
import { fightPath } from '../seo/athletes'
import type { RankingCategory } from '../shared/types/api'

export function TitleCalendar({ lang }: { lang: string }) {
  const titles = useUpdates()?.titles?.filter(([day]) => day >= new Date().toISOString().slice(0, 10))
  if (!titles?.length) return null
  return (
    <aside className="division-desk">
      <h3>
        {L(
          lang,
          'Próximas disputas de cinturão',
          'Upcoming title fights',
          'Prochains combats pour le titre',
          'Próximas peleas por el título',
        )}
      </h3>
      {titles.map(([day, a, b, weight, event]) => (
        <Link key={day + a} to={fightPath(a, b)} className="block py-2">
          <span className="text-sm text-[var(--muted)]">
            {new Date(day + 'T12:00Z').toLocaleDateString(localeTag(lang), { timeZone: 'UTC' })} · {event} ·{' '}
            {getDivisionName(weight, lang)}
          </span>
          <strong className="block text-xl">
            {a} × {b} <ArrowUpRight aria-hidden="true" className="inline size-4" />
          </strong>
        </Link>
      ))}
    </aside>
  )
}

export function DivisionPulse({
  active,
  lang,
  org = 'ufc',
}: {
  active: RankingCategory
  lang: string
  org?: string
}) {
  const data = useUpdates()
  const [asOf, selectDate] = useState('')
  const [selected, set] = useState('')
  const [now] = useState(() => Date.now())
  const fmt = (d: string) => new Date(d + 'T12:00Z').toLocaleDateString(localeTag(lang), { timeZone: 'UTC' })
  const label = (n: number) => (n === 0 ? L(lang, 'Cinturão', 'Champion', 'Titre', 'Cinturón') : '#' + n)
  const athletes = active.entries
    .map(({ fighter, rank }) => {
      const points = data?.history[org + '|' + fighter + '|' + active.category] ?? []
      const [date, last] = points.at(-1) ?? []
      const prior = [...points].reverse().find(([d]) => now - Date.parse(d) >= 7 * 86400000)
      const age = now - Date.parse(date ?? '')
      const delta = prior && age >= 0 && age < 7 * 86400000 && Number(last) === rank ? Number(prior[1]) - rank : 0
      return { fighter, points, delta }
    })
    .filter((x) => x.points.length)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
  const item = athletes.find((x) => x.fighter === selected) ?? athletes[0]
  if (!item) return null
  const { points } = item
  const places = points.map((p) => Number(p[1]))
  const reign =
    org === 'ufc' && places.at(-1) === 0 ? data?.reigns?.[item.fighter + '|' + active.category] : undefined
  const days = Math.floor((now - Date.parse(reign || points[0][0])) / 86400000)
  const first = Date.parse(points[0][0])
  const span = Math.max(1, Date.parse(points[points.length - 1][0]) - first)
  const scale = 45 / Math.max(15, ...places)
  const coords = places.map((n, i) => [10 + ((Date.parse(points[i][0]) - first) * 280) / span, 6 + n * scale])
  return (
    <aside className="division-desk">
      <div className="flex flex-wrap justify-between gap-2">
        <h3>
          {L(lang, 'Evolução no ranking', 'Ranking history', 'Évolution du classement', 'Historial del ranking')}
        </h3>
        {org === 'ufc' && (
          <Link className="text-sm underline underline-offset-4" to={divisionPath(active.category)}>
            {getDivisionName(active.category, lang)} <ArrowUpRight aria-hidden="true" className="inline size-4" />
          </Link>
        )}
      </div>
      <details className="ops">
        <summary>
          Vektor Replay · {L(lang, 'Ranking por data', 'Ranking by date', 'Classement par date', 'Clasificación por fecha')}
        </summary>
        <select
          aria-label={L(lang, 'Data', 'Date', 'Date', 'Fecha')}
          value={asOf}
          onChange={(e) => selectDate(e.target.value)}
        >
          <option value="">—</option>
          {[
            ...new Set(
              Object.entries(data?.history || {})
                .filter(([k]) => k.startsWith(org + '|') && k.endsWith('|' + active.category))
                .flatMap(([, p]) => p.map((x) => x[0])),
            ),
          ]
            .sort()
            .reverse()
            .map((d) => (
              <option key={d} value={d}>
                {fmt(d)}
              </option>
            ))}
        </select>
        {asOf && (
          <>
            <small>
              {L(
                lang,
                'Somente posições registradas nesta data',
                'Only positions recorded on this date',
                'Positions enregistrées ce jour uniquement',
                'Solo puestos registrados ese día',
              )}
            </small>
            {Object.entries(data?.history || {})
              .filter(([k]) => k.startsWith(org + '|') && k.endsWith('|' + active.category))
              .flatMap(([k, p]) =>
                p.filter((x) => x[0] === asOf).map((x) => ({ name: k.split('|')[1], rank: Number(x[1]) })),
              )
              .sort((a, b) => a.rank - b.rank)
              .map((r) => (
                <p key={r.name}>
                  {label(r.rank)} · {r.name}
                </p>
              ))}
          </>
        )}
      </details>
      {athletes.some((x) => x.delta !== 0) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {L(lang, 'Últimos 7 dias', 'Last 7 days', '7 derniers jours', 'Últimos 7 días')}
          {[athletes.find((x) => x.delta > 0), athletes.find((x) => x.delta < 0)].map(
            (x) =>
              x && (
                <button key={x.fighter} className="ghost-action px-3" onClick={() => set(x.fighter)}>
                  {x.fighter} {x.delta > 0 ? '↑' : '↓'} {Math.abs(x.delta)}
                </button>
              ),
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <select
            className="soft-input w-full p-3 font-semibold"
            aria-label={L(lang, 'Atleta', 'Fighter', 'Athlète', 'Atleta')}
            value={item.fighter}
            onChange={(e) => set(e.target.value)}
          >
            {athletes.map((x) => (
              <option key={x.fighter}>{x.fighter}</option>
            ))}
          </select>
          <p className="mt-2 text-sm">
            {L(
              lang,
              'Melhor posição registrada',
              'Best recorded rank',
              'Meilleur rang observé',
              'Mejor puesto registrado',
            )}{' '}
            <b>{label(Math.min(...places))}</b>
            {days > 0 && (
              <span className="block">
                {reign
                  ? L(lang, 'Reinado atual', 'Current reign', 'Règne actuel', 'Reinado actual')
                  : L(
                      lang,
                      'Desde o primeiro registro',
                      'Since first record',
                      'Depuis le premier relevé',
                      'Desde el primer registro',
                    )}{' '}
                · {days} {L(lang, 'dias', 'days', 'jours', 'días')}
              </span>
            )}
          </p>
        </div>
        <div>
          {places.length > 1 && (
            <svg aria-hidden="true" viewBox="0 0 300 58" className="w-full max-h-24">
              <polyline points={coords.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.6" />
              {coords.map(([x, y], i) => (
                <circle key={i} cx={x} cy={y} r="3" fill="var(--brand-action)">
                  <title>
                    {fmt(points[i][0])} · {label(places[i])}
                  </title>
                </circle>
              ))}
            </svg>
          )}
          <details className="text-sm tabular-nums">
            <summary className="cursor-pointer">
              {L(lang, 'Registros desde', 'Records since', 'Relevés depuis', 'Registros desde')}{' '}
              {fmt(points[0][0])}
            </summary>
            {points.map(([d], i) => (
              <p key={d}>
                {fmt(d)} · {label(places[i])}
              </p>
            ))}
          </details>
        </div>
      </div>
    </aside>
  )
}
