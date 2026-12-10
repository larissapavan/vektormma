import { track } from '@vercel/analytics'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { CopyLinkButton } from '../../shared/components/CopyLinkButton'
import { DataConfidenceNote } from '../../shared/components/DataConfidenceNote'
import { FighterSelect } from '../../shared/components/FighterSelect'
import { PageHeader } from '../../shared/components/ui/PageHeader'
import { factorSentence } from '../../shared/data/explainMatchup'
import { formatProbabilityPair } from '../../shared/data/probability'
import { normalizeFighterName } from '../../shared/hooks/useFighterImages'
import { useFighterPicker } from '../../shared/hooks/useFighters'
import { predictFight } from '../../shared/services/api'
import type { PredictionResponse } from '../../shared/types/api'

function validSelection(a: string, b: string, c: string) {
  const names = [a, b, c].map(normalizeFighterName)
  return names.every(Boolean) && new Set(names).size === 3
}

type MatchupResult = PromiseSettledResult<PredictionResponse>

export function OpponentComparison() {
  const { i18n: { language: lang }, t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const a = params.get('a') ?? ''
  const b = params.get('b') ?? ''
  const c = params.get('c') ?? ''
  const [fighter, setFighter] = useState(a)
  const [first, setFirst] = useState(b)
  const [second, setSecond] = useState(c)
  const [attempt, retry] = useState(0)
  const [results, setResults] = useState<MatchupResult[] | null>(null)
  const { fighters, loading, error } = useFighterPicker()
  const canCompare = validSelection(a, b, c)
  const submitted = validSelection(fighter, first, second)
  const dirty = fighter !== a || first !== b || second !== c
  const sharePath = `/predictor?${new URLSearchParams({ compare: '1', a, b, c })}`
  const analysisPath = a && b ? `/predictor?${new URLSearchParams({ a, b })}` : '/predictor'
  const placeholder = t('predictor.searchPlaceholder', 'Search fighter by name...')

  useEffect(() => {
    if (!canCompare) return
    let cancelled = false
    const started = performance.now()
    if (import.meta.env.PROD) track('opponent_comparison_started')
    Promise.allSettled([predictFight(a, b), predictFight(a, c)]).then((next) => {
      if (cancelled) return
      setResults(next)
      const resultsAvailable = next.filter((result) => result.status === 'fulfilled').length
      if (import.meta.env.PROD) {
        track('opponent_comparison_finished', {
          duration_ms: Math.round(performance.now() - started),
          results_available: resultsAvailable,
        })
      }
    })
    return () => { cancelled = true }
  }, [a, b, c, canCompare, attempt])

  function rerun() {
    setResults(null)
    retry((count) => count + 1)
  }

  return (
    <div className="space-y-5">
      <Link className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4" to={analysisPath}>
        {L(lang, 'Voltar ao simulador', 'Back to the simulator', 'Retour au simulateur', 'Volver al simulador')}
      </Link>
      <PageHeader
        title={L(lang, 'Comparar oponentes', 'Compare opponents', 'Comparer les adversaires', 'Comparar rivales')}
        description={L(lang, 'Escolha um lutador e dois oponentes para comparar as chances no mesmo modelo.', 'Choose one fighter and two opponents to compare their chances using the same model.', 'Choisissez un combattant et deux adversaires pour comparer leurs chances avec le même modèle.', 'Elige un peleador y dos rivales para comparar sus probabilidades con el mismo modelo.')}
      />
      {error ? <p role="alert" className="error-note">{error}</p> : null}
      <form className="space-y-3 border-y border-[var(--rule)] py-4" onSubmit={(event) => {
        event.preventDefault()
        if (!submitted) return
        if (dirty) setParams({ compare: '1', a: fighter, b: first, c: second })
        else rerun()
      }}>
        <div className="grid gap-3 md:grid-cols-3">
          <FighterSelect label={L(lang, 'Lutador fixo', 'Fixed fighter', 'Combattant de référence', 'Peleador de referencia')} corner="red" value={fighter}
            fighters={fighters.filter(({ name }) => name !== first && name !== second)} placeholder={placeholder} onChange={setFighter} />
          <FighterSelect label={L(lang, 'Oponente 1', 'Opponent 1', 'Adversaire 1', 'Rival 1')} corner="blue" value={first}
            fighters={fighters.filter(({ name }) => name !== fighter && name !== second)} placeholder={placeholder} onChange={setFirst} />
          <FighterSelect label={L(lang, 'Oponente 2', 'Opponent 2', 'Adversaire 2', 'Rival 2')} corner="blue" value={second}
            fighters={fighters.filter(({ name }) => name !== fighter && name !== first)} placeholder={placeholder} onChange={setSecond} />
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!submitted || loading || (canCompare && !results && !dirty)} className="primary-action min-h-11 px-4">
            {L(lang, 'Comparar confrontos', 'Compare matchups', 'Comparer les combats', 'Comparar enfrentamientos')}
          </button>
          {canCompare && !dirty ? <CopyLinkButton href={sharePath} /> : null}
        </div>
        {canCompare && !results ? <p role="status">{L(lang, 'Calculando previsões…', 'Calculating predictions…', 'Calcul des pronostics…', 'Calculando predicciones…')}</p> : null}
      </form>
      {results ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[b, c].map((opponent, index) => (
            <ComparisonCard key={opponent} fighter={a} opponent={opponent} result={results[index]} lang={lang} />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function ComparisonCard({ fighter, opponent, result, lang }: { fighter: string; opponent: string; result: MatchupResult; lang: string }) {
  const analysisPath = `/predictor?${new URLSearchParams({ a: fighter, b: opponent })}`
  const answer = result.status === 'fulfilled' ? result.value : null
  const names = { a: answer?.fighter_a_profile.name ?? fighter, b: answer?.fighter_b_profile.name ?? opponent }
  const odds = answer ? formatProbabilityPair(answer.fighter_a_probability, answer.fighter_b_probability) : null
  const factor = answer?.main_factors[0]
  return (
    <section className="min-w-0 space-y-3 border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-5">
      <h2 className="break-words text-2xl">{names.a} vs. {names.b}</h2>
      {answer && odds ? (
        <>
          <dl className="grid grid-cols-2 gap-3 border-y border-[var(--rule)] py-3">
            {[names.a, names.b].map((name, index) => (
              <div key={name} className="min-w-0">
                <dt className="break-words text-sm text-[var(--muted)]">{name}</dt>
                <dd className={`font-display text-4xl font-black tabular-nums ${index ? 'text-[var(--blue-text)]' : 'text-[var(--red-text)]'}`}>{odds[index]}</dd>
              </div>
            ))}
          </dl>
          {factor ? (
            <p className="text-sm">
              <strong>{L(lang, 'Fator de maior peso', 'Top factor', 'Facteur principal', 'Factor principal')}</strong>
              <span className="block text-[var(--muted)]">{factorSentence(factor, names, lang)}</span>
            </p>
          ) : null}
          <DataConfidenceNote confidence={answer.data_confidence} />
        </>
      ) : <p role="status" className="text-sm text-[var(--muted)]">{L(lang, 'Previsão indisponível para este confronto.', 'Prediction unavailable for this matchup.', 'Pronostic indisponible pour ce combat.', 'Predicción no disponible para este enfrentamiento.')}</p>}
      <Link to={analysisPath} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
        onClick={() => { if (import.meta.env.PROD) track('opponent_comparison_analysis_opened') }}>
        {L(lang, 'Abrir análise completa', 'Open full analysis', 'Ouvrir l’analyse complète', 'Abrir análisis completo')}
      </Link>
    </section>
  )
}
