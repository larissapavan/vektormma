import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import type { FighterProfile } from '../shared/types/api'
import type { Bout } from '../shared/data/unified'
import { Radar } from '../shared/components/Scouting'
import { stylePools, styleOf, styleNotes, STYLE_METRICS } from '../shared/data/style'
import { useStats } from './Competition'
function useLabels() {
  const {
    i18n: { language: l },
  } = useTranslation()
  return { t: (...args: [string, string, string, string]) => L(l, ...args) }
}
export function RatingLine({ name }: { name: string }) {
  const { t } = useLabels()
  const series = useStats<{ day: string; score: number; win: boolean }[][]>(
    '/career-comparison?' + new URLSearchParams({ a: name, b: '' }),
  )?.[0]
  if (!series?.length) return null
  const values = series.map((s) => s.score)
  const low = Math.min(...values),
    high = Math.max(...values)
  const points = values.map((v, i) => [
    series.length === 1 ? 150 : 5 + (290 * i) / (series.length - 1),
    65 - (55 * (v - low)) / Math.max(1, high - low),
  ])
  return (
    <section className="rating-line">
      <div>
        <h2>Vektor Rating</h2>
        <b>{values.at(-1)}</b>
        <small>UFC · {series.at(-1)?.day}</small>
      </div>
      <div>
        <svg viewBox="0 0 300 75" aria-hidden="true">
          {[10, 38, 65].map((y) => (
            <path key={y} stroke="var(--rule)" d={'M0 ' + y + 'h300'} />
          ))}
          <polyline
            points={points.map((p) => p.join(',')).join(' ')}
            stroke="var(--brand-action)"
            strokeWidth="2"
            fill="none"
          />
          {points.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i === points.length - 1 ? 3 : 1.8} fill="var(--brand-action)" />
          ))}
        </svg>
        <details>
          <summary>
            {t(
              'Nota após cada luta decidida',
              'Rating after each decided bout',
              'Note après chaque combat décisif',
              'Puntuación tras cada pelea decidida',
            )}{' '}
            · {series.length}
          </summary>
          <small>
            {t(
              'Sem desconto por inatividade',
              'Before inactivity penalties',
              'Avant pénalité d’inactivité',
              'Antes de penalizar la inactividad',
            )}{' '}
            · <Link to="/explore">Vektor Rating ↗</Link>
          </small>
          {series.map((s, i) => (
            <p key={i}>
              {s.day} · {s.score}
            </p>
          ))}
        </details>
      </div>
    </section>
  )
}

export function RoundBreakdown({ rows }: { rows: Bout[] }) {
  const { t } = useLabels()
  const fights = rows.filter((f) => f.result && (!f.discipline || f.discipline.toUpperCase() === 'MMA'))
  const known = fights.filter((f) => f.round && f.round > 0)
  if (!known.length) return null
  return (
    <section className="round-table">
      <h2>{t('Round de encerramento', 'Ending round', 'Round final', 'Asalto final')}</h2>
      <small>
        {t(
          'Lutas decididas com round registrado',
          'Decided bouts with a recorded round',
          'Combats décisifs avec round connu',
          'Peleas decididas con asalto registrado',
        )}{' '}
        · {known.length}/{fights.length}
      </small>
      <table>
        <thead>
          <tr>
            <th>Round</th>
            <th>{t('Vitórias', 'Wins', 'Victoires', 'Victorias')}</th>
            <th>{t('Derrotas', 'Losses', 'Défaites', 'Derrotas')}</th>
            <th>KO/TKO</th>
            <th>SUB</th>
            <th>DEC</th>
          </tr>
        </thead>
        <tbody>
          {[...new Set(known.map((f) => f.round!))]
            .sort((a, b) => a - b)
            .map((r) => {
              const part = known.filter((f) => f.round === r)
              const wins = part.filter((f) => f.result === 'win').length
              return (
                <tr key={r}>
                  <th>R{r}</th>
                  <td>{wins}</td>
                  <td>{part.length - wins}</td>
                  {[/ko|knockout/i, /sub/i, /dec/i].map((re) => (
                    <td key={re.source}>{part.filter((f) => re.test(f.method || '')).length}</td>
                  ))}
                </tr>
              )
            })}
        </tbody>
      </table>
      <small>
        {t(
          'Métodos incluem vitórias e derrotas. Outros desfechos não entram nas três colunas.',
          'Methods include wins and losses. Other finishes are omitted.',
          'Victoires et défaites incluses. Autres méthodes exclues.',
          'Métodos incluyen victorias y derrotas. Otros desenlaces excluidos.',
        )}
      </small>
    </section>
  )
}

export function Matchup({ fighters, a, b }: { fighters: FighterProfile[]; a: string; b: string }) {
  const { t } = useLabels()
  const {i18n} = useTranslation()
  const left = fighters.find((f) => f.name === a),
    right = fighters.find((f) => f.name === b)
  if (!left || !right || a === b) return null
  const pools = stylePools(fighters)
  const x = styleOf(left, pools),
    y = styleOf(right, pools)
  const sample = STYLE_METRICS.filter((m) => x[m.key].percentile != null && y[m.key].percentile != null)
  if (sample.length < 3) return null
  return (
    <details className="ops">
      <summary>
        Vektor Matchup · {sample.length}/{STYLE_METRICS.length}
      </summary>
      <b style={{ color: 'var(--red-text)' }}>{a}</b> / <b style={{ color: 'var(--blue-text)' }}>{b}</b>
      <Radar a={x} b={y} />
      {styleNotes(left,right,pools,i18n.language).map(note=><p className="mt-3 max-w-prose" key={note}>{note}</p>)}
      <small>
        {t(
          'Percentis de carreira em relação aos ativos de cada divisão.',
          'Career percentiles relative to active fighters in each division.',
          'Percentiles de carrière par rapport aux actifs de chaque catégorie.',
          'Percentiles de carrera frente a los activos de cada división.',
        )}{' '}
        <Link to="/model">{t('Metodologia', 'Methodology', 'Méthodologie', 'Metodología')} ↗</Link>
      </small>
    </details>
  )
}
