import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { L, localeTag } from '../../i18n/lang'
import { formatProbabilityPair } from '../../shared/data/probability'
import { predictFight } from '../../shared/services/api'
import type { MainFactor, PredictionResponse } from '../../shared/types/api'
import { localizeFeature } from '../../shared/utils/localizeFeature'

function strongerFactors(base: MainFactor[], alternative: MainFactor[]) {
  const baseByKey = new Map(base.map((factor) => [factor.key ?? factor.feature, factor.magnitude]))
  return alternative.flatMap((factor) => {
    const previous = baseByKey.get(factor.key ?? factor.feature)
    if (previous == null || Math.round(factor.magnitude * 1000) <= Math.round(previous * 1000)) return []
    return [{ factor, gain: factor.magnitude - previous }]
  }).sort((a, b) => b.gain - a.gain).slice(0, 3)
}

export function RoundsComparison({ fighterA, fighterB }: { fighterA: string; fighterB: string }) {
  const { i18n: { language: lang } } = useTranslation()
  const titleId = useId()
  const [comparison, setComparison] = useState<[PredictionResponse, PredictionResponse] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const number = new Intl.NumberFormat(localeTag(lang), { maximumFractionDigits: 1, signDisplay: 'exceptZero' })
  const [base, alternative] = comparison ?? []
  const fighters = [fighterA, fighterB]
  const roundsLabel = (rounds: 3 | 5) => L(lang, `${rounds} rounds`, `${rounds} rounds`, `${rounds} rounds`, `${rounds} asaltos`)
  const factors = base && alternative ? strongerFactors(base.main_factors, alternative.main_factors) : []
  const baselineOdds = base && formatProbabilityPair(base.fighter_a_probability, base.fighter_b_probability)
  const scenarioOdds = alternative && formatProbabilityPair(alternative.fighter_a_probability, alternative.fighter_b_probability)
  const sameDisplayedOdds = baselineOdds && scenarioOdds &&
    baselineOdds[0] === scenarioOdds[0] && baselineOdds[1] === scenarioOdds[1]
  const deltaA = base && alternative ? (alternative.fighter_a_probability - base.fighter_a_probability) * 100 : 0

  async function compare() {
    setLoading(true)
    setError(false)
    try {
      const results = await Promise.all([predictFight(fighterA, fighterB, 3), predictFight(fighterA, fighterB, 5)])
      if (results[0].scheduled_rounds !== 3 || results[1].scheduled_rounds !== 5) throw new Error('Round scenarios unavailable')
      setComparison(results)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section aria-labelledby={titleId} className="rounded-sm border border-[var(--rule)] bg-[var(--panel)]">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div>
          <h2 id={titleId} className="text-2xl">
            {sameDisplayedOdds
              ? L(lang, '3 ou 5 rounds', '3 or 5 rounds', '3 ou 5 rounds', '3 o 5 asaltos')
              : L(lang, 'Comparar cenários', 'Compare scenarios', 'Comparer les scénarios', 'Comparar escenarios')}
          </h2>
          {comparison ? null : (
            <p className="mt-1 max-w-[68ch] text-sm text-[var(--muted)]">
              {L(lang,
                'O que muda na estimativa do modelo se o mesmo confronto tiver três ou cinco rounds?',
                'How does the model’s estimate change for the same matchup over three or five rounds?',
                'Comment l’estimation du modèle évolue-t-elle pour le même combat en trois ou cinq rounds ?',
                '¿Cómo cambia la estimación del modelo para el mismo enfrentamiento a tres o cinco asaltos?',
              )}
            </p>
          )}
          {sameDisplayedOdds && baselineOdds ? (
            <div className="mt-1 space-y-2 text-sm">
              <p className="text-[var(--muted)]">
                {L(lang, 'A previsão exibida fica igual nos dois cenários.', 'The displayed prediction is the same in both scenarios.', 'La prévision affichée est identique dans les deux scénarios.', 'La predicción mostrada es la misma en ambos escenarios.')}
              </p>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 font-semibold tabular-nums">
                {fighters.map((fighter, index) => (
                  <li key={fighter}>{fighter} <strong>{baselineOdds[index]}</strong></li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
        {comparison ? null : (
          <button type="button" onClick={() => void compare()} disabled={loading} className="ghost-action inline-flex min-h-11 items-center px-4">
            {L(lang, 'Comparar 3 e 5 rounds', 'Compare 3 and 5 rounds', 'Comparer 3 et 5 rounds', 'Comparar 3 y 5 asaltos')}
          </button>
        )}
      </div>
      {loading ? <p role="status" className="px-4 pb-4 text-sm sm:px-5">{L(lang, 'Calculando cenários…', 'Calculating scenarios…', 'Calcul des scénarios…', 'Calculando escenarios…')}</p> : null}
      {error ? (
        <p role="alert" className="px-4 pb-4 text-sm sm:px-5">
          {L(lang, 'Os cenários estão indisponíveis no momento. Tente novamente.', 'Round scenarios are unavailable right now. Try again.', 'Les scénarios sont indisponibles pour le moment. Réessayez.', 'Los escenarios no están disponibles por el momento. Vuelve a intentarlo.')}
        </p>
      ) : null}
      {baselineOdds && scenarioOdds && !sameDisplayedOdds ? (
        <div className="space-y-4 border-t border-[var(--rule)] p-4 sm:p-5">
          <table className="w-full table-fixed text-sm tabular-nums">
            <caption className="sr-only">{L(lang, 'Chance de vitória por cenário', 'Win chance by scenario', 'Chance de victoire par scénario', 'Probabilidad de victoria por escenario')}</caption>
            <thead>
              <tr className="text-left">
                <td className="w-2/5" />
                <th scope="col" className="px-1 pb-2 text-center">
                  {L(lang, 'Previsão-base', 'Baseline', 'Prévision de base', 'Predicción base')}
                  <span className="block font-normal text-[var(--muted)]">{roundsLabel(3)}</span>
                </th>
                <th scope="col" className="px-1 pb-2 text-center">
                  {L(lang, 'Cenário simulado', 'Simulated scenario', 'Scénario simulé', 'Escenario simulado')}
                  <span className="block font-normal text-[var(--muted)]">{roundsLabel(5)}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {fighters.map((fighter, index) => {
                const delta = index === 0 ? deltaA : -deltaA
                return (
                  <tr key={fighter} className="border-t border-[var(--rule)]">
                    <th scope="row" className="break-words py-2.5 pr-2 text-left">{fighter}</th>
                    <td className="px-1 text-center text-lg font-bold">{baselineOdds[index]}</td>
                    <td className="px-1 text-center text-lg font-bold">{scenarioOdds[index]} <span className="block text-xs font-semibold text-[var(--ink)] sm:inline">{number.format(delta)} p.p.</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {factors.length > 0 ? (
        <details className="border-t border-[var(--rule)] px-4 text-sm sm:px-5">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">
            {L(lang, 'Fatores que ganharam peso em cinco rounds', 'Factors with more weight over five rounds', 'Facteurs qui pèsent davantage en cinq rounds', 'Factores con más peso a cinco asaltos')}
          </summary>
          <ul className="list-disc space-y-1 pb-4 pl-5 text-[var(--muted)]">
            {factors.map(({ factor }) => <li key={factor.key ?? factor.feature}>{localizeFeature(factor.feature, lang)} · {factor.impact}</li>)}
          </ul>
        </details>
      ) : null}
    </section>
  )
}
