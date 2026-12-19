import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { L } from '../../i18n/lang'
import { useFighters } from '../hooks/useFighters'
import { normalizeFighterName } from '../hooks/useFighterImages'
import { STYLE_METRICS, styleOf, stylePools, type StyleKey } from '../data/style'
import type { Bout } from '../data/unified'

type Shape = Record<StyleKey, { percentile: number | null }>
export function Radar({ a, b }: { a: Shape; b?: Shape }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const axes = STYLE_METRICS.filter((m) => a[m.key].percentile != null && (!b || b[m.key].percentile != null))
  if (axes.length < 3) return null
  function point(i: number, v: number) {
    const angle = (i * 2 * Math.PI) / axes.length - Math.PI / 2
    return [145 + Math.cos(angle) * v, 145 + Math.sin(angle) * v]
  }
  function polygon(shape: Shape | number) {
    return axes
      .map((m, i) => point(i, typeof shape === 'number' ? shape : (shape[m.key].percentile ?? 0)).join(','))
      .join(' ')
  }
  const ordered = [...axes].sort((x, y) => a[y.key].percentile! - a[x.key].percentile!)
  return (
    <figure className="radar">
      <svg viewBox="0 0 290 290" aria-hidden="true">
        {[25, 50, 75, 100].map((v) => (
          <polygon key={v} points={polygon(v)} fill="none" stroke="var(--rule)" strokeWidth={v === 50 ? 3 : 1} />
        ))}
        {axes.map((m, i) => {
          const [x, y] = point(i, 122)
          return (
            <g key={m.key}>
              <line x1="145" y1="145" x2={x} y2={y} stroke="var(--rule)" />
              <text
                x={x}
                y={y + 5}
                textAnchor="middle"
                fill="var(--ink)"
                stroke="var(--panel)"
                strokeWidth="5"
                paintOrder="stroke"
              >
                {i + 1}
              </text>
            </g>
          )
        })}
        {[a, b].map(
          (s, i) =>
            s && (
              <polygon
                key={i}
                points={polygon(s)}
                stroke={i ? 'var(--blue-text)' : 'var(--red-text)'}
                strokeDasharray={i ? '6 3' : undefined}
                fill={i ? 'var(--blue)' : 'var(--red)'}
                fillOpacity=".17"
                strokeWidth="3"
              />
            ),
        )}
      </svg>
      <figcaption>
        <strong>
          {L(
            l,
            'Percentil na divisão',
            'Division percentile',
            'Percentile de la catégorie',
            'Percentil en la división',
          )}
        </strong>
        {axes.map((m, i) => (
          <div className="flex justify-between gap-3 py-1" key={m.key}>
            <span>
              {i + 1}. {m.label(l)}
            </span>
            <b className="whitespace-nowrap tabular-nums">
              <span className="text-[var(--red-text)]">{a[m.key].percentile}</span>
              {b && <span className="text-[var(--blue-text)]"> / {b[m.key].percentile}</span>}
            </b>
          </div>
        ))}
        {!b && (
          <p className="mt-2">
            {L(
              l,
              'Maior e menor posição relativa',
              'Highest and lowest relative rank',
              'Rangs extrêmes',
              'Mayor y menor posición relativa',
            )}{' '}
            · {ordered[0].label(l)} / {ordered[ordered.length - 1].label(l)}
          </p>
        )}
      </figcaption>
    </figure>
  )
}
export function Scouting({ name, rows }: { name: string; rows: Bout[] }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const { fighters } = useFighters()
  const pool = useMemo(() => stylePools(fighters), [fighters])
  const roster = useMemo(() => new Map(fighters.map((f) => [normalizeFighterName(f.name), f])), [fighters])
  const athlete = roster.get(normalizeFighterName(name))
  const fights = rows
    .filter((r) => r.result && (!r.discipline || r.discipline.toUpperCase() === 'MMA'))
    .slice()
    .reverse()
  if (!fights.length) return null
  const groups = new Map<string, number[]>()
  const years = new Map<string, number[]>()
  const add = (map: Map<string, number[]>, key: string, win: number) =>
    map.set(key, [...(map.get(key) ?? []), win])
  for (const f of fights) {
    const won = Number(f.result === 'win')
    if (f.date) add(years, f.date.slice(0, 4), won)
    const other = roster.get(normalizeFighterName(f.opponent))
    if (!other) continue
    const s = styleOf(other, pool)
    const v = s.volume.percentile,
      t = s.takedowns.percentile
    if (v == null || t == null) continue
    add(
      groups,
      v - t >= 20
        ? L(l, 'Trocação', 'Striking', 'Frappe', 'Golpeo')
        : t - v >= 20
          ? L(l, 'Quedas', 'Takedowns', 'Amenées au sol', 'Derribos')
          : L(l, 'Misto', 'Mixed', 'Mixte', 'Mixto'),
      won,
    )
  }
  return (
    <section className="arena space-y-4">
      <h2>{L(l, 'Raio-X', 'Scouting report', 'Profil technique', 'Radiografía')}</h2>
      {athlete && <Radar a={styleOf(athlete, pool)} />}
      <h3>{L(l, 'Vitórias por ano', 'Wins by year', 'Victoires par an', 'Victorias por año')}</h3>
      {[...years]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([y, list]) => (
          <div className="flex items-center gap-3" key={y}>
            <b>{y}</b>
            <div className="flex flex-1 gap-1">
              {list.map((win, i) => (
                <span
                  aria-hidden="true"
                  className="h-3 flex-1"
                  style={{ background: win ? 'var(--positive)' : 'var(--rule)' }}
                  key={i}
                />
              ))}
            </div>
            <span>
              {list.filter(Boolean).length}/{list.length}
            </span>
          </div>
        ))}
      {groups.size > 0 && (
        <>
          <h3>{L(l, 'Contra cada estilo', 'By opponent style', 'Par style adverse', 'Según el estilo rival')}</h3>
          <p className="text-sm text-[var(--muted)]">
            {L(
              l,
              'Vitórias em lutas decididas. Estilo estimado pelos percentis atuais de golpes e quedas do adversário. Diferença menor que 20 pontos indica misto. Sem dados suficientes, o adversário fica de fora.',
              'Wins in decided bouts. Current striking and takedown volume percentiles classify opponents. Gaps under 20 points are mixed. Missing data excluded.',
              'Victoires sur combats décisifs. Percentiles actuels de frappes et amenées au sol. Écart sous 20 points : mixte. Données manquantes exclues.',
              'Victorias en peleas decididas. Percentiles actuales de golpes y derribos. Diferencia menor a 20 puntos indica mixto. Se excluyen datos faltantes.',
            )}
          </p>
          {[...groups].map(([g, list]) => (
            <div className="arena-row" key={g}>
              <b>{g}</b>
              <span>
                {list.filter(Boolean).length}/{list.length}
              </span>
            </div>
          ))}
        </>
      )}
    </section>
  )
}
