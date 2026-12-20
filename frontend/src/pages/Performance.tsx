import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { L, localeTag } from '../i18n/lang'
import { getDivisionName } from '../shared/data/divisions'
import { useSpoilers } from '../shared/hooks/useSpoilers'
import './performance.css'

type Score = [number, number[], [string, string, number, number][]]
type Roster = Record<string, Score>
type Audit = {
  baseline: number
  drift: number | null
  date: string
  years: Record<string, [number, number]>
  divisions: Record<string, [number, number, number, number]>
}

function useReport<T>(file: string) {
  const [data, set] = useState<T | null>()
  useEffect(() => {
    const ctrl = new AbortController()
    fetch('/performance-' + file + '.json', { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then(set)
      .catch(() => {
        if (!ctrl.signal.aborted) set(null)
      })
    return () => ctrl.abort()
  }, [file])
  return data
}

function Status({ failed }: { failed: boolean }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  return (
    <p role="status">
      {failed
        ? L(l, 'Dados indisponíveis', 'Data unavailable', 'Données indisponibles', 'Datos no disponibles')
        : L(l, 'Carregando…', 'Loading…', 'Chargement…', 'Cargando…')}
    </p>
  )
}

export function Performance({ initial = [] }: { initial?: string[] }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [open, toggle] = useState(false)
  const hidden = useSpoilers()
  if (hidden) return null
  return (
    <details className="vx-performance" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        Vektor Index ·{' '}
        {L(
          l,
          'Comparar até 4 atletas',
          'Compare up to 4 fighters',
          'Comparer jusqu’à 4 athlètes',
          'Comparar hasta 4 atletas',
        )}
      </summary>
      {open && <Comparison key={initial.join('|')} initial={initial} />}
    </details>
  )
}

function Comparison({ initial }: { initial: string[] }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const data = useReport<Roster>('index')
  const [names, set] = useState(Array.from({ length: 4 }, (_, i) => initial[i] || ''))
  if (!data) return <Status failed={data === null} />
  const list = Object.keys(data)
  const selected = names.filter((n, i) => Object.hasOwn(data, n) && names.indexOf(n) === i)
  const labels = [
    L(l, 'Adversários', 'Opposition', 'Adversaires', 'Rivales'),
    L(l, 'Vitórias', 'Wins', 'Victoires', 'Victorias'),
    L(l, 'Precisão', 'Accuracy', 'Précision', 'Precisión'),
    L(l, 'Defesa', 'Defense', 'Défense', 'Defensa'),
    L(l, 'Domínio', 'Dominance', 'Domination', 'Dominio'),
    L(l, 'Consistência', 'Consistency', 'Régularité', 'Regularidad'),
  ]
  const display = (x: number) => x.toLocaleString(localeTag(l), { minimumFractionDigits: 1 })
  return (
    <>
      <p>
        {L(
          l,
          'Índice experimental de 0 a 100. Últimas 3 a 5 lutas do UFC com dados completos. Uma pontuação de 60 não significa 60% de chance de vitória.',
          'Experimental score from 0 to 100 using the last 3–5 eligible UFC fights. A score of 60 does not mean a 60% win probability.',
          'Indice expérimental de 0 à 100 sur les 3 à 5 derniers combats UFC admissibles. Un score de 60 ne signifie pas 60 % de chances de victoire.',
          'Índice experimental de 0 a 100 sobre las últimas 3 a 5 peleas válidas de UFC. Un 60 no implica un 60 % de probabilidad de ganar.',
        )}
      </p>
      <div className="vx-selectors">
        {names.map((name, i) => (
          <label key={i}>
            {L(l, 'Atleta', 'Fighter', 'Athlète', 'Atleta')} {i + 1}
            <select value={name} onChange={(e) => set(names.map((n, j) => (j === i ? e.target.value : n)))}>
              <option value="">—</option>
              {name && !Object.hasOwn(data, name) && (
                <option value={name}>
                  {name} ·{' '}
                  {L(l, 'sem dados suficientes', 'insufficient data', 'données insuffisantes', 'datos insuficientes')}
                </option>
              )}
              {list.map((n) => (
                <option key={n} disabled={name !== n && names.includes(n)}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {selected.length > 0 && (
        <div className="vx-scroll" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">UFC</th>
                {selected.map((n) => (
                  <th scope="col" key={n}>
                    {n}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {['Vektor Index', ...labels].map((label, i) => {
                const values = selected.map((n) => (i === 0 ? data[n][0] : data[n][1][i - 1]))
                return (
                  <tr key={label}>
                    <th scope="row">
                      {label} {i > 0 && <small>{[25, 20, 15, 15, 15, 10][i - 1]}%</small>}
                    </th>
                    {values.map((v, j) => (
                      <td key={selected[j]}>
                        {display(v)}
                        {v === Math.max(...values) && v > Math.min(...values) && (
                          <strong aria-label={L(l, 'maior valor', 'highest value', 'valeur maximale', 'valor máximo')}>
                            {' '}
                            ↑
                          </strong>
                        )}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {selected.map((n) => (
        <details key={n}>
          <summary>
            {n} · {data[n][2].length} {L(l, 'lutas', 'fights', 'combats', 'peleas')}
          </summary>
          <div className="vx-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{labels[0]}</th>
                  <th scope="col">{labels[2]}</th>
                  <th scope="col">{labels[3]}</th>
                </tr>
              </thead>
              <tbody>
                {data[n][2].map(([date, other, a, b]) => (
                  <tr key={date + other}>
                    <th scope="row">
                      <small>{date}</small> {other}
                    </th>
                    {[a, b].map((value, i) => (
                      <td key={i}>
                        <meter min="0" max="100" value={value} aria-label={labels[i + 2]} /> {value}%
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ))}
      <p>
        {L(
          l,
          'Médias por luta. Adversários usa (vitórias anteriores + 1) ÷ (lutas decididas anteriores + 2). Vitórias mede a fração vencida. Nos golpes significativos, medimos acertos por tentativa, defesa por tentativa rival, participação nos acertos totais e frequência de vantagem em acertos. Empates em acertos contam metade.',
          'Per-fight averages. Opposition uses (prior wins + 1) ÷ (prior decided bouts + 2). Wins measures win rate. Significant strikes measure accuracy, avoidance, share of combined landed strikes and frequency of outlanding the opponent. Ties count half.',
          'Moyennes par combat. Adversaires utilise (victoires antérieures + 1) ÷ (combats décidés antérieurs + 2). Puis taux de victoire, précision, défense, part des frappes significatives réussies et fréquence de supériorité en frappes. Une égalité vaut la moitié.',
          'Promedios por pelea. Rivales usa (victorias previas + 1) ÷ (peleas decididas previas + 2). Luego tasa de victoria, precisión, defensa, proporción de golpes significativos conectados y frecuencia de superar al rival en aciertos. Los empates cuentan la mitad.',
        )}
      </p>
      <Link className="underline" to="/track-record">
        {L(l, 'Validação histórica', 'Historical validation', 'Validation historique', 'Validación histórica')} →
      </Link>
    </>
  )
}

export function Validation() {
  const [open, toggle] = useState(false)
  const {
    i18n: { language: l },
  } = useTranslation()
  return (
    <details className="vx-performance" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        Vektor Index ·{' '}
        {L(
          l,
          'Validação e previsões por categoria',
          'Validation and predictions by division',
          'Validation et pronostics par catégorie',
          'Validación y pronósticos por categoría',
        )}
      </summary>
      {open && <AuditTable />}
    </details>
  )
}

function AuditTable() {
  const report = useReport<Audit>('audit')
  const {
    i18n: { language: l },
  } = useTranslation()
  if (!report) return <Status failed={report === null} />
  const [correct, count] = Object.values(report.years).reduce(([c, n], [wins, total]) => [c + wins, n + total], [0, 0])
  const pct = (a: number, b: number) =>
    (a / b).toLocaleString(localeTag(l), { style: 'percent', maximumFractionDigits: 1 })
  return (
    <>
      <p>
        {L(
          l,
          'Teste retrospectivo do índice até',
          'Retrospective index evaluation through',
          'Test rétrospectif de l’indice au',
          'Evaluación retrospectiva del índice hasta',
        )}{' '}
        {report.date}.{' '}
        {L(
          l,
          'Vitórias do maior índice calculado antes do evento. Exclui empates e amostras insuficientes.',
          'Wins by the higher pre-event score. Ties and insufficient samples excluded.',
          'Victoires du meilleur indice avant l’événement. Égalités et échantillons insuffisants exclus.',
          'Victorias del índice superior previo al evento. Se excluyen empates y muestras insuficientes.',
        )}
      </p>
      {count > 0 && (
        <p>
          <strong>
            Vektor Index · {correct}/{count} · {pct(correct, count)}
          </strong>
          <br />
          {L(
            l,
            'Referência pela taxa de vitórias recente, com meio ponto em empates',
            'Recent win rate baseline, ties worth half a point',
            'Référence par taux de victoire récent, égalité à un demi-point',
            'Referencia por tasa de victorias reciente, medio punto por empate',
          )}{' '}
          · {pct(report.baseline, count)}
        </p>
      )}
      {Object.entries(report.years).map(([year, [wins, total]]) => (
        <p key={year}>
          <b>{year}</b> · {wins}/{total} · {pct(wins, total)}
        </p>
      ))}
      <h3>
        {L(
          l,
          'Modelo preditivo · previsões registradas e resolvidas',
          'Prediction model · settled logged picks',
          'Modèle prédictif · pronostics enregistrés et résolus',
          'Modelo predictivo · pronósticos registrados y resueltos',
        )}
      </h3>
      <p>
        {L(
          l,
          'Amostras pequenas por categoria. Interprete com cautela.',
          'Small samples by division. Interpret cautiously.',
          'Petits échantillons par catégorie. Prudence.',
          'Muestras pequeñas por categoría. Interpretar con cautela.',
        )}
      </p>
      {report.drift != null && (
        <p>
          {L(
            l,
            'Mudança na distribuição de confiança entre as últimas 30 previsões e as 30 anteriores, em faixas de 10 pontos percentuais.',
            'Change in confidence distribution between the latest 30 predictions and the previous 30, in 10-point bands.',
            'Évolution de la confiance entre les 30 derniers pronostics et les 30 précédents, par tranches de 10 points.',
            'Cambio de confianza entre los últimos 30 pronósticos y los 30 anteriores, por intervalos de 10 puntos.',
          )}{' '}
          TV = {report.drift} (0–1).
        </p>
      )}
      <div className="vx-scroll" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>UFC</th>
              <th>{L(l, 'Acertos', 'Correct', 'Réussites', 'Aciertos')}</th>
              <th>Brier</th>
              <th>Log loss</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(report.divisions).map(([key, [n, hits, brier, loss]]) => (
              <tr key={key}>
                <th scope="row">{getDivisionName(key, l)}</th>
                <td>
                  {hits}/{n}
                </td>
                <td>{brier}</td>
                <td>{loss}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
