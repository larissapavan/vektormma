import {MatchPlan} from "./MatchPlan"
import {SharePoster} from "../shared/components/SharePoster"
import { track } from '@vercel/analytics'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, ArrowRight, LoaderCircle } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L, formatDecimal, formatShare, localeTag } from '../i18n/lang'
import { translateHometown, translateStance } from '../shared/data/fightLabels'
import { ChampionBelt } from '../shared/components/ChampionBelt'
import { CopyLinkButton } from '../shared/components/CopyLinkButton'
import { FighterAvatar } from '../shared/components/FighterAvatar'
import { FactorEvidence, FactorSampleCoverage } from '../shared/components/FactorEvidence'
import { FighterProfileModal } from '../shared/components/FighterProfileModal'
import { FighterSelect } from '../shared/components/FighterSelect'
import { FighterBadges, FlagList, TitleFightBadge } from '../shared/components/FighterBadges'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { MatchupSummary } from '../shared/components/MatchupSummary'
import { RecentFightsPanel } from '../shared/components/RecentFightsPanel'
import { StyleComparison } from '../shared/components/StyleComparison'
import { getFighterImageUrl, normalizeFighterName, useFighterImages } from '../shared/hooks/useFighterImages'
import { useEventPage } from '../shared/hooks/useEventPage'
import { useFighterPicker } from '../shared/hooks/useFighters'
import { factorSentence } from '../shared/data/explainMatchup'
import { localizePredictionMessage } from '../shared/data/probability'
import { DataConfidenceNote } from '../shared/components/DataConfidenceNote'
import { localizeFeature } from '../shared/utils/localizeFeature'
import { shownMetrics } from '../shared/data/modelAccuracy'
import { useModelInfo } from '../shared/hooks/useModelInfo'
import { usePrediction } from '../shared/hooks/usePrediction'
import { BoutMode } from '../shared/components/ui/BoutMode'
import { DetailSection } from '../shared/components/ui/DetailSection'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { useScheduledBout } from '../shared/hooks/useScheduledBout'
import { ProbabilityBand } from '../shared/components/ui/ProbabilityBand'
import { getMatchupTitleFight } from '../shared/data/titleFights'
import { getFighterProfile, getFighterPerformance } from '../shared/services/api'
import type { FighterPerformance, FighterProfile, MainFactor, PredictionResponse, RecentEvaluation } from '../shared/types/api'
import { RecordedFightSummary } from './event/RecordedFightSummary'
import { RoundsComparison } from './predictor/RoundsComparison'
import { PremiumMembership } from './predictor/PremiumMembership'
import { OpponentComparison } from './predictor/OpponentComparison'

/**
 * Pick two fighters and see the model's estimated win chance, what weighs on it, the numbers side by side, their
 * styles compared and each one's recent fights. It also absorbed the old matchup analysis page (/matchup-intelligence
 * redirects here). `preset` chooses the corners from a fight's own address (/fight/a-vs-b); ?a= and ?b= still win.
 */
export function Predictor({ preset }: { preset?: { a: string; b: string } } = {}) {
  const [params] = useSearchParams()
  if (!preset && params.get('compare') === '1') return <OpponentComparison key={params.toString()} />
  return <SingleMatchup preset={preset} />
}

function SingleMatchup({ preset }: { preset?: { a: string; b: string } }) {
  const { t, i18n } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const presetA = searchParams.get('a') || searchParams.get('fighter_a') || preset?.a || ''
  const presetB = searchParams.get('b') || searchParams.get('fighter_b') || preset?.b || ''
  const returnEvent = searchParams.get('returnEvent')
  const eventName = searchParams.get('event')
  const recordSlug = searchParams.get('record')
  const [nameA, setNameA] = useState(() => presetA)
  const [nameB, setNameB] = useState(() => presetB)
  const [profileName, setProfileName] = useState<string | null>(null)
  const { fighters, loading, error: fightersError } = useFighterPicker()
  const { modelInfo, health } = useModelInfo()
  const { prediction: answer, loading: predicting, error: predictionError, runPrediction } = usePrediction()
  // The pair the last answer was asked for. A corner changed since then leaves it behind: its numbers are not this pair's.
  const [asked, setAsked] = useState(() => `${presetA}|${presetB}`)
  const prediction = asked === `${nameA}|${nameB}` ? answer : null
  const resultRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  const { event: recordedEvent } = useEventPage(recordSlug)
  const names = [nameA, nameB].map(normalizeFighterName).sort()
  const recordedFight = recordedEvent?.fights.find(({ fighter_1, fighter_2 }) => {
    const pair = [fighter_1, fighter_2].map(normalizeFighterName).sort()
    return pair[0] === names[0] && pair[1] === names[1]
  })
  const entry = useRef(presetA && presetB && presetA !== presetB ? 'prefilled' : 'manual')
  const visitStarted = useRef<number | null>(null)
  const pairTracked = useRef(false)
  const resultTracked = useRef(false)
  const requestStarted = useRef<number | null>(null)

  useEffect(() => {
    if (!import.meta.env.PROD || visitStarted.current !== null) return
    visitStarted.current = performance.now()
    track('simulator_opened', { entry: entry.current })
  }, [])

  const requestPrediction = (first: string, second: string) => {
    requestStarted.current = performance.now()
    return runPrediction(first, second)
  }

  const refreshPrediction = () => {
    if (asked === `${nameA}|${nameB}` && nameA && nameB && nameA !== nameB) {
      void requestPrediction(nameA, nameB)
    }
  }

  const chooseCorner = (side: 'a' | 'b', value: string) => {
    if (side === 'a') setNameA(value)
    else setNameB(value)
    const next = new URLSearchParams(searchParams)
    if (value) next.set(side, value)
    else next.delete(side)
    setSearchParams(next, { replace: true })
  }

  const swapCorners = () => {
    if (!nameA && !nameB) return
    const nextA = nameB
    const nextB = nameA
    setNameA(nextA)
    setNameB(nextB)
    const next = new URLSearchParams(searchParams)
    if (nextA) next.set('a', nextA)
    else next.delete('a')
    if (nextB) next.set('b', nextB)
    else next.delete('b')
    setSearchParams(next, { replace: true })
    if (prediction) {
      setAsked(`${nextA}|${nextB}`)
      void requestPrediction(nextA, nextB)
    }
  }

  useEffect(() => {
    if (!presetA || !presetB || presetA === presetB) return
    void requestPrediction(presetA, presetB)
    // Only auto-score when the page mounts with URL params
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const profileA = useSimulatorProfile(nameA, fighters.find((fighter) => fighter.name === nameA))
  const profileB = useSimulatorProfile(nameB, fighters.find((fighter) => fighter.name === nameB))
  const fighterA = profileA ?? prediction?.fighter_a_profile ?? null
  const fighterB = profileB ?? prediction?.fighter_b_profile ?? null
  const canScore = Boolean(nameA && nameB && nameA !== nameB)

  useEffect(() => {
    if (!import.meta.env.PROD || !canScore || pairTracked.current || visitStarted.current === null) return
    pairTracked.current = true
    track('simulator_pair_ready', {
      entry: entry.current,
      duration_ms: Math.round(performance.now() - visitStarted.current),
    })
  }, [canScore])

  useEffect(() => {
    if (!import.meta.env.PROD || !prediction || predicting || resultTracked.current || requestStarted.current === null) return
    resultTracked.current = true
    track('simulator_result_viewed', {
      entry: entry.current,
      duration_ms: Math.round(performance.now() - requestStarted.current),
    })
  }, [prediction, predicting])

  const score = async () => {
    if (!canScore) return
    try {
      setError(null)
      setAsked(`${nameA}|${nameB}`)
      const scored = await requestPrediction(nameA, nameB)
      // The result sits above the corners: take the reader (and the focus) to it.
      if (scored) {
        resultRef.current?.focus({ preventScroll: true })
        resultRef.current?.scrollIntoView?.({ block: 'start' })
      }
    } catch {
      setError(
        L(
          i18n.language,
          'Falha na previsão. Verifique a conexão com o servidor e tente novamente.',
          'Prediction failed. Check whether the backend is available and try again.',
          'Échec du calcul. Vérifiez que le serveur est accessible et réessayez.',
          'Falló el pronóstico. Verifica que el servidor esté disponible e inténtalo de nuevo.',
        ),
      )
    }
  }

  // Each fighter's recent fights, once the model has scored the pair.
  const performanceKey = prediction ? `${prediction.fighter_a_profile.name}|${prediction.fighter_b_profile.name}` : ''
  const [recentPerformance, setPerformance] = useState<{ key: string; a: FighterPerformance | null; b: FighterPerformance | null } | null>(null)
  useEffect(() => {
    if (!performanceKey) return
    const [first, second] = performanceKey.split('|')
    let cancelled = false
    Promise.all([getFighterPerformance(first), getFighterPerformance(second)])
      .then(([a, b]) => {
        if (!cancelled) setPerformance({ key: performanceKey, a, b })
      })
      .catch(() => {
        if (!cancelled) setPerformance({ key: performanceKey, a: null, b: null })
      })
    return () => {
      cancelled = true
    }
  }, [performanceKey])
  const performanceReady = recentPerformance?.key === performanceKey ? recentPerformance : null
  const performanceLoading = Boolean(performanceKey) && performanceReady == null

  const activeFighters = useMemo(() => fighters.filter((fighter) => fighter.is_active).length, [fighters])
  const scheduled = useScheduledBout('ufc', nameA, nameB)
  const shown = shownMetrics(modelInfo, i18n.language)
  const problem = error ?? predictionError ?? fightersError

  // With a fight to show (a shared link, or after scoring one) the result comes first and the corners below it.
  const showResult = Boolean(prediction) || (predicting && canScore)

  return (
    <div className="prediction-screen space-y-5 sm:space-y-6">
      {eventName && nameA && nameB ? (
        <nav aria-label={L(i18n.language, 'Navegação estrutural', 'Breadcrumb', 'Fil d’Ariane', 'Ruta de navegación')}>
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
            <li>
              <Link to={`/events?q=${encodeURIComponent(eventName)}`} className="text-[var(--ink)] underline decoration-[var(--rule)] underline-offset-4 hover:decoration-[var(--ink)]">
                {eventName}
              </Link>
            </li>
            <li aria-hidden="true" className="text-[var(--muted)]">/</li>
            <li className="text-[var(--ink)]">
              {nameA} vs {nameB}
            </li>
          </ol>
        </nav>
      ) : null}
      <PageHeader
        title={t('predictor.whoTakesIt', 'Who takes it?')}
        description={showResult ? undefined : L(i18n.language, 'Selecione dois lutadores para simular o confronto.', 'Select two fighters to simulate the matchup.', 'Choisissez deux combattants pour simuler le combat.', 'Elige dos peleadores para simular el enfrentamiento.')}
      />

      {problem ? (
        <p className="rounded-sm border border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/15 px-3 py-2 text-sm font-semibold text-[var(--text-gold)]">{problem}</p>
      ) : null}

      {showResult ? (
        <div ref={resultRef} tabIndex={-1} className="scroll-mt-4 space-y-3 outline-none">
          <Scorecard prediction={prediction} evaluation={modelInfo?.recent_evaluation ?? null} fighterA={fighterA} fighterB={fighterB} scheduled={scheduled} />
          {prediction && <details className="source-note">
            <summary>{L(i18n.language,'Como interpretar a previsão','How to read the prediction','Comprendre le pronostic','Cómo interpretar el pronóstico')}</summary>
            <p>{L(i18n.language,'A porcentagem estima a chance de vitória com base nas lutas documentadas. Pouco histórico e mudanças de categoria limitam a comparação.','The percentage estimates win probability using recorded fights. Short histories and division changes limit comparisons.','Le pourcentage estime la probabilité de victoire. Un historique court et les changements de catégorie limitent la comparaison.','El porcentaje estima la probabilidad de victoria. Un historial breve y los cambios de categoría limitan la comparación.')}</p>
            {modelInfo?.recent_evaluation&&<p>{modelInfo.model_name} · {modelInfo.recent_evaluation.start} – {modelInfo.recent_evaluation.end} · {modelInfo.recent_evaluation.fights} {L(i18n.language,'lutas avaliadas','fights evaluated','combats évalués','peleas evaluadas')}</p>}
            <Link to="/model">{L(i18n.language,'Metodologia','Methodology','Méthodologie','Metodología')} ↗</Link>{' · '}
            <Link to="/track-record">{L(i18n.language,'Previsões verificadas','Verified picks','Pronostics vérifiés','Pronósticos verificados')} ↗</Link>
          </details>}
          {prediction && <MatchPlan lang={i18n.language} pick={prediction}/>}
          {prediction && <SharePoster a={prediction.fighter_a_profile} b={prediction.fighter_b_profile} p={prediction.fighter_a_probability}/>}
          {prediction ? (
            <div className="flex flex-wrap gap-2">
              <CopyLinkButton
                href={`/predictor?${new URLSearchParams({ a: prediction.fighter_a_profile.name, b: prediction.fighter_b_profile.name, ...(recordedFight && recordSlug ? { record: recordSlug } : {}) })}`}
                label={L(i18n.language, 'Copiar link do combate', 'Copy matchup link', 'Copier le lien du combat', 'Copiar enlace del enfrentamiento')}
              />
              <a className="inline-flex min-h-11 items-center px-3 text-sm font-semibold underline underline-offset-4" href="#simulation-controls">
                {L(i18n.language, 'Trocar lutadores', 'Change fighters', 'Changer les combattants', 'Cambiar peleadores')}
              </a>
            </div>
          ) : null}
        </div>
      ) : null}

      {recordedFight && recordedEvent ? (
        <section aria-label={L(i18n.language, 'Registro do evento', 'Event record', 'Archive de l’événement', 'Registro del evento')} className="space-y-2">
          <Link to={`/events/${recordedEvent.slug}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">{recordedEvent.name}</Link>
          <RecordedFightSummary fight={recordedFight} lang={i18n.language} />
        </section>
      ) : null}

      <div id="simulation-controls" className="scroll-mt-20 space-y-3 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-3 sm:p-5">
        <div className="grid items-end gap-2 grid-cols-[minmax(0,1fr)_44px] sm:grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)] sm:gap-4">
          <div className="col-start-1 row-start-1">
            <FighterSelect
              label={t('predictor.redCorner', 'Red corner')}
              corner="red"
              value={nameA}
              fighters={fighters}
              disabledFighterName={nameB}
              placeholder={t('predictor.searchPlaceholder', 'Search fighter by name...')}
              onChange={(val) => chooseCorner('a', val)}
            />
          </div>

          <div className="col-start-2 row-span-2 row-start-1 flex h-full items-center justify-center sm:row-span-1 sm:items-end">
            <button
              type="button"
              onClick={swapCorners}
              disabled={!nameA && !nameB}
              title={L(i18n.language, 'Inverter cantos (vermelho ⇄ azul)', 'Swap corners (red ⇄ blue)', 'Inverser les coins (rouge ⇄ bleu)', 'Intercambiar esquinas (roja ⇄ azul)')}
              aria-label={L(i18n.language, 'Inverter cantos', 'Swap corners', 'Inverser les coins', 'Intercambiar esquinas')}
              className="ghost-action grid h-11 w-11 place-items-center disabled:opacity-40"
            >
              <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="col-start-1 row-start-2 sm:col-start-3 sm:row-start-1">
            <FighterSelect
              label={t('predictor.blueCorner', 'Blue corner')}
              corner="blue"
              value={nameB}
              fighters={fighters}
              disabledFighterName={nameA}
              placeholder={t('predictor.searchPlaceholder', 'Search fighter by name...')}
              onChange={(val) => chooseCorner('b', val)}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={score}
          disabled={!canScore || predicting || loading}
          className="primary-action flex min-h-14 w-full cursor-pointer items-center justify-center gap-3 rounded-sm px-6 text-base"
        >
          {predicting ? <LoaderCircle className="h-5 w-5 animate-spin" /> : null}
          {predicting ? t('predictor.predicting', 'Judges are scoring...') : t('predictor.predictMatchup', 'Score the fight')}
          {canScore && !predicting ? <ArrowRight className="h-5 w-5" /> : null}
        </button>

        <Link
          to={`/predictor?${new URLSearchParams({ compare: '1', a: nameA, b: nameB })}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
        >
          {L(i18n.language, 'Comparar oponentes', 'Compare opponents', 'Comparer les adversaires', 'Comparar rivales')}
        </Link>
      </div>

      {prediction && !predicting ? (
        <>
          {prediction.main_factors.length > 0 ? (
            <DetailSection title={L(i18n.language, 'Fatores da previsão', 'Prediction factors', 'Facteurs du pronostic', 'Factores del pronóstico')}>
              <Drivers factors={prediction.premium_access ? prediction.main_factors : prediction.main_factors.slice(0, 3)} names={{ a: prediction.fighter_a_profile.name, b: prediction.fighter_b_profile.name }} />
            </DetailSection>
          ) : null}
          {prediction.premium_access && modelInfo?.features.includes('scheduled_rounds') ? (
            <RoundsComparison key={asked} fighterA={prediction.fighter_a_profile.name} fighterB={prediction.fighter_b_profile.name} />
          ) : null}
        </>
      ) : null}
      <PremiumMembership billingReturn={searchParams.get('billing')} openAccount={searchParams.get('membership') === '1'} showOffer={Boolean(prediction && !prediction.premium_access)} onAccessChange={refreshPrediction} />
      {searchParams.has('returnMma') ? (
        <Link to={searchParams.get('returnMma') === 'research' ? '/mma?view=research' : '/mma?view=favorites'} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          {L(i18n.language, 'Voltar à central de MMA', 'Back to the MMA hub', 'Retour au centre MMA', 'Volver a la central de MMA')}
        </Link>
      ) : null}
      {returnEvent && /^[a-z0-9-]+$/.test(returnEvent) ? (
        <Link to={`/events/${returnEvent}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          {L(i18n.language, 'Voltar ao card', 'Back to the card', 'Retour à la carte', 'Volver a la cartelera')}
        </Link>
      ) : null}
      {prediction && !predicting ? (
        <>
          <DetailSection title={L(i18n.language, 'Estilos e lutas recentes', 'Styles and recent fights', 'Styles et combats récents', 'Estilos y peleas recientes')}>
            <StyleComparison fighterA={prediction.fighter_a_profile} fighterB={prediction.fighter_b_profile} />
            <RecentFightsPanel
              nameA={prediction.fighter_a_profile.name}
              nameB={prediction.fighter_b_profile.name}
              performanceA={performanceReady?.a ?? null}
              performanceB={performanceReady?.b ?? null}
              loading={performanceLoading}
            />
          </DetailSection>
        </>
      ) : null}

      {fighterA || fighterB ? (
        <DetailSection title={L(i18n.language, 'Fichas e estatísticas dos lutadores', 'Fighter profiles and stats', 'Profils et statistiques', 'Fichas y estadísticas')}>
          <div className="grid gap-4 lg:grid-cols-2">
            {fighterA ? <Corner side="red" fighter={fighterA} onOpenProfile={setProfileName} /> : null}
            {fighterB ? <Corner side="blue" fighter={fighterB} onOpenProfile={setProfileName} /> : null}
          </div>
          {fighterA && fighterB ? <TaleOfTape fighterA={fighterA} fighterB={fighterB} /> : null}
        </DetailSection>
      ) : null}

      <DetailSection title={L(i18n.language, 'Base de dados e desempenho do modelo', 'Model data and performance', 'Données et performances du modèle', 'Datos y rendimiento del modelo')}>
        <Scoreboard
          cells={[
            {
              label: t('predictor.fightsOnFile', 'Fights on file'),
              value: health?.fights_tracked ? health.fights_tracked.toLocaleString(localeTag(i18n.language)) : '—',
              note: resultsThrough(health?.latest_fight_date ?? null, i18n.language),
            },
            {
              label: t('predictor.fighters', 'Fighters'),
              value: (health?.fighters_loaded ?? fighters.length).toLocaleString(localeTag(i18n.language)),
              note: activeFighters ? `${activeFighters.toLocaleString(localeTag(i18n.language))} ${t('predictor.active', 'active')}` : undefined,
            },
            {
              label: t('predictor.modelAccuracy', 'Model accuracy'),
              value: shown.accuracy != null ? formatShare(shown.accuracy, i18n.language) : '—',
              note: shown.caption || undefined,
            },
          ]}
        />
      </DetailSection>

      {profileName ? (
        <FighterProfileModal
          key={profileName}
          name={profileName}
          onClose={() => setProfileName(null)}
          onSelectFighter={setProfileName}
        />
      ) : null}
    </div>
  )
}

function resultsThrough(dataThrough: string | null, lang: string): string | undefined {
  const date = dataThrough ? new Date(`${dataThrough}T00:00:00`) : null
  if (!date || Number.isNaN(date.getTime())) return undefined
  const label = date.toLocaleDateString(localeTag(lang), { month: 'short', day: 'numeric', year: 'numeric' })
  return L(lang, `Resultados até ${label}`, `Results through ${label}`, `Résultats jusqu’au ${label}`, `Resultados hasta ${label}`)
}

/** The numbers behind the model, in one open row: no boxes, a rule between columns on wide screens. */
function Scoreboard({ cells }: { cells: { label: string; value: string; note?: string; alert?: boolean; onlineDot?: boolean }[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
      {cells.map((cell) => (
        <div key={cell.label} className="min-w-0 lg:border-l lg:border-[var(--border-subtle)] lg:pl-6 lg:first:border-l-0 lg:first:pl-0">
          <p className="text-label font-semibold text-[var(--text-muted)]">{cell.label}</p>
          <p className={`mt-1 flex items-center gap-2 font-display text-2xl font-bold leading-none tabular-nums sm:text-3xl ${cell.alert ? 'text-[var(--text-red)]' : 'text-[var(--text-primary)]'}`}>
            {cell.onlineDot ? (
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[var(--accent-green)] animate-pulse" aria-hidden="true" />
            ) : null}
            <span className="min-w-0 truncate">{cell.value}</span>
          </p>
          {cell.note ? <p className="mt-1 text-xs text-[var(--text-muted)]">{cell.note}</p> : null}
        </div>
      ))}
    </div>
  )
}

function useSimulatorProfile(name: string, entry: object | undefined) {
  const [profile, setProfile] = useState<{ name: string; data: FighterProfile | null }>()

  const fullEntry = entry && 'reach_cm' in entry ? entry as FighterProfile : null

  useEffect(() => {
    // An older API can still send the full catalog while the deployments roll out.
    if (!name || fullEntry) return
    let active = true
    getFighterProfile(name)
      .then((data) => { if (active) setProfile({ name, data }) })
      .catch(() => { if (active) setProfile({ name, data: null }) })
    return () => { active = false }
  }, [fullEntry, name])

  return fullEntry ?? (profile?.name === name ? profile.data : null)
}

function Corner({ side, fighter, onOpenProfile }: {
  side: 'red' | 'blue'
  fighter: FighterProfile
  onOpenProfile: (name: string) => void
}) {
  const { imageByName } = useFighterImages()
  const border = side === 'red' ? 'border-l-[var(--red)]' : 'border-l-[var(--blue)]'

  return (
    <section className={`min-w-0 rounded-sm border border-l-4 border-[var(--border-subtle)] ${border} bg-[var(--bg-surface)] p-4`}>
      <FighterSheet fighter={fighter} imageUrl={getFighterImageUrl(fighter.name, imageByName, fighter.image_url)} onOpenProfile={() => onOpenProfile(fighter.name)} />
    </section>
  )
}

function FighterSheet({ fighter, imageUrl, onOpenProfile }: { fighter: FighterProfile; imageUrl: string | null; onOpenProfile: () => void }) {
  const { i18n } = useTranslation()
  const record = `${fighter.wins ?? 0}-${fighter.losses ?? 0}${fighter.draws ? `-${fighter.draws}` : ''}`
  const place = translateHometown(fighter.hometown ?? fighter.country, i18n.language)
  const rows: [string, string][] = [
    [L(i18n.language, 'Idade', 'Age', 'Âge', 'Edad'), fighter.age ? `${fighter.age.toFixed(0)}` : '—'],
    [L(i18n.language, 'Altura', 'Height', 'Taille', 'Estatura'), fighter.height_cm ? `${fighter.height_cm.toFixed(0)} cm` : '—'],
    [L(i18n.language, 'Envergadura', 'Reach', 'Allonge', 'Alcance'), fighter.reach_cm ? `${fighter.reach_cm.toFixed(0)} cm` : '—'],
    [L(i18n.language, 'Peso', 'Weight', 'Poids', 'Peso'), fighter.weight_lbs ? `${fighter.weight_lbs.toFixed(0)} lb` : '—'],
    [L(i18n.language, 'Base', 'Stance', 'Garde', 'Guardia'), translateStance(fighter.stance, i18n.language) || '—'],
    [L(i18n.language, 'Taxa de vitória', 'Win rate', 'Taux de victoire', 'Porcentaje de victorias'), fighter.win_rate != null ? formatShare(fighter.win_rate, i18n.language) : '—'],
  ]

  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onOpenProfile}
          className="shrink-0 cursor-pointer transition hover:scale-105"
          title={L(i18n.language, `Abrir perfil completo de ${fighter.name}`, `Open ${fighter.name}'s full profile`, `Ouvrir le profil complet de ${fighter.name}`, `Abrir el perfil completo de ${fighter.name}`)}
        >
          <FighterAvatar name={fighter.name} imageUrl={imageUrl} className="h-16 w-16 sm:h-28 sm:w-28" />
        </button>
        <div className="min-w-0">
          <h3 className="poster-display flex flex-wrap items-center gap-2 text-2xl leading-none sm:text-3xl text-[var(--text-primary)]">
            <button
              type="button"
              onClick={onOpenProfile}
              className="min-h-11 truncate text-left transition hover:text-[var(--ink)] cursor-pointer sm:min-h-0"
            >
              {fighter.name}
            </button>
            <span className="text-xs font-bold text-[var(--text-muted)]">({record})</span>
          </h3>
          {fighter.nickname ? (
            <p className="mt-1 truncate text-xs font-semibold text-[var(--ink)]">
              “{fighter.nickname}”
            </p>
          ) : null}
          {place ? <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">{place}</p> : null}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {fighter.belt ? <ChampionBelt /> : null}
            <FighterBadges badges={fighter.badges} />
            <FlagList fighter={fighter} />
          </div>
        </div>
      </div>

      <dl className="hidden gap-x-4 gap-y-3 border-t border-[var(--border-subtle)] pt-3 sm:grid sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="truncate text-label text-[var(--text-muted)]">{label}</dt>
            <dd className="poster-display mt-1 truncate text-lg text-[var(--text-primary)]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Scorecard({
  prediction,
  evaluation,
  fighterA,
  fighterB,
  scheduled,
}: {
  prediction: PredictionResponse | null
  evaluation: RecentEvaluation | null
  fighterA: FighterProfile | null
  fighterB: FighterProfile | null
  scheduled: { name: string } | null
}) {
  const { i18n } = useTranslation()
  const titleFightInfo = getMatchupTitleFight(
    prediction?.fighter_a_profile ?? fighterA,
    prediction?.fighter_b_profile ?? fighterB,
  )

  return (
    <section className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl leading-none">{L(i18n.language, 'Chance de vitória estimada', 'Estimated win chance', 'Chance de victoire estimée', 'Probabilidad de victoria estimada')}</h2>
          {titleFightInfo?.title_fight ? <TitleFightBadge fight={titleFightInfo} /> : null}
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {prediction ? (
          <>
            <BoutMode event={scheduled} current />
            <div className="flex items-end justify-between gap-4 leading-tight">
              <span className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--muted)]"><span className="h-2.5 w-2.5 shrink-0 bg-[var(--red)]" aria-hidden="true" />{L(i18n.language, 'Canto vermelho', 'Red corner', 'Coin rouge', 'Esquina roja')}</span>
                <span className="block text-base font-bold sm:text-lg">{prediction.fighter_a_profile.name}</span>
              </span>
              <span className="min-w-0 text-right">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--muted)]"><span className="h-2.5 w-2.5 shrink-0 bg-[var(--blue)]" aria-hidden="true" />{L(i18n.language, 'Canto azul', 'Blue corner', 'Coin bleu', 'Esquina azul')}</span>
                <span className="block text-base font-bold sm:text-lg">{prediction.fighter_b_profile.name}</span>
              </span>
            </div>
            <ProbabilityBand nameA={prediction.fighter_a_profile.name} nameB={prediction.fighter_b_profile.name} probabilityA={prediction.fighter_a_probability} />
            {/edge in this matchup/.test(prediction.message) ? null : <p className="text-[15px] leading-6 text-[var(--muted)]">{localizePredictionMessage(prediction.message, prediction.predicted_winner, i18n.language)}</p>}
            <MatchupSummary prediction={prediction} evaluation={evaluation} />
            {prediction.data_confidence?.level === 'solid' && (
              <p className="border-l-4 border-[var(--brand-action)] pl-3 text-sm font-semibold">
                {L(i18n.language,'Cobertura de dados sólida. A probabilidade é uma estimativa.','Solid data coverage. The probability is an estimate.','Données solides. La probabilité reste une estimation.','Cobertura de datos sólida. La probabilidad es una estimación.')}
              </p>
            )}
            <DataConfidenceNote confidence={prediction.data_confidence} />
          </>
        ) : (
          <LoadingSkeleton className="h-[140px]" label={L(i18n.language, 'Calculando a chance de vitória', 'Working out the win chance', 'Calcul de la chance de victoire', 'Calculando la probabilidad de victoria')} />
        )}
      </div>
    </section>
  )
}

/** The factors behind the estimate; each bar takes the colour of the corner it favours. */
function Drivers({ factors, names }: { factors: MainFactor[]; names: { a: string; b: string } | null }) {
  const { i18n } = useTranslation()
  const max = Math.max(...factors.map((factor) => factor.magnitude), 0.01)
  const [showAll, setShowAll] = useState(false)
  const all = factors.slice(0, 6)
  const rows = showAll ? all : all.slice(0, 3)

  return (
    <section className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-3">
        <h2 className="text-2xl leading-none">{L(i18n.language, 'O que mais pesou', 'What weighed most', 'Ce qui a le plus pesé', 'Lo que más pesó')}</h2>
      </div>

      <div className="driver-list space-y-3 p-4 sm:p-5">
        <details className="border-b border-[var(--rule)] pb-2 text-sm">
          <summary className="cursor-pointer py-2 font-bold">{L(i18n.language, 'Como ler o SHAP', 'How to read SHAP', 'Comprendre SHAP', 'Cómo leer SHAP')}</summary>
          {L(i18n.language,
            'O SHAP mostra como cada dado mudou a previsão em relação à média do modelo. Uma barra duas vezes maior indica o dobro do impacto no cálculo, sem dobrar a chance de vitória.',
            'SHAP shows how each input shifted the prediction from the model average. A bar twice as long means twice the impact on the model score, not twice the chance of winning.',
            'SHAP montre comment chaque donnée écarte la prédiction de la moyenne du modèle. Une barre deux fois plus longue indique un effet double sur le score, sans doubler les chances de victoire.',
            'SHAP muestra cómo cada dato aleja la predicción del promedio del modelo. Una barra el doble de larga indica el doble de impacto en el cálculo, sin duplicar la probabilidad de ganar.')}
        </details>
        <p className="text-sm text-[var(--muted)]">{L(i18n.language,
          'A barra mais longa indica o fator de maior peso. As outras mostram o peso relativo a ele. A cor indica o canto favorecido.',
          'The longest bar marks the strongest factor. Other bars show relative weight. Color identifies the favored corner.',
          'La barre la plus longue indique le facteur principal. Les autres montrent leur poids relatif. La couleur indique le coin favorisé.',
          'La barra más larga indica el factor de mayor peso. Las demás muestran su peso relativo. El color indica la esquina favorecida.')}</p>
        {rows.length ? (
          rows.map((factor, index) => (
            <div key={factor.feature}>
              <div className="flex items-end gap-2">
                <span className="poster-display w-5 shrink-0 text-lg text-[var(--ink)]">{index + 1}</span>
                {/* The name takes the room it needs and the dotted leader fills what is left: with both at flex-1 the name was
                    cut at half the row ("Diferença de golpes recebidos p...") while the dots took the other half. */}
                <span className="min-w-0 break-words text-sm font-bold text-[var(--ink)]">
                  {localizeFeature(factor.feature, i18n.language)}
                </span>
                <span className="poster-leader min-w-3 border-dotted border-[var(--border-default)]" aria-hidden="true" />
                <span className="max-w-[42%] shrink-0 break-words text-right text-sm font-bold text-[var(--ink)]">{factor.impact}</span>
              </div>
              <div className="mt-1 h-2 rounded-sm overflow-hidden bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
                <div className={`h-full ${factor.impact === names?.a ? 'bg-[var(--red)]' : 'bg-[var(--blue)]'}`} style={{ width: `${Math.min(100, (factor.magnitude / max) * 100)}%` }} />
              </div>
              <p className="mt-1.5 text-sm leading-6 text-[var(--text-secondary)]">
                {names ? factorSentence(factor, names, i18n.language) : null}
              </p>
              {names ? <FactorEvidence factor={factor} names={names} lang={i18n.language} /> : null}
            </div>
          )).concat(
            all.length > 3 ? (
              <button
                key="more"
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll((current) => !current)}
                className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-bold text-[var(--ink)] underline decoration-2 underline-offset-[5px]"
              >
                {showAll
                  ? L(i18n.language, 'Mostrar só os três principais', 'Show only the top three', 'N’afficher que les trois premiers', 'Mostrar solo los tres principales')
                  : L(i18n.language, `Ver todos os fatores (${all.length})`, `See every factor (${all.length})`, `Voir tous les facteurs (${all.length})`, `Ver todos los factores (${all.length})`)}
              </button>
            ) : [],
            names ? <FactorSampleCoverage key="coverage" factors={rows} names={names} lang={i18n.language} /> : [],
            rows.some((factor) => factor.key) ? (
              <p key="note" className="border-t border-[var(--border-subtle)] pt-3 text-sm leading-6 text-[var(--text-muted)]">
                {L(
                  i18n.language,
                  'Os números são os que o modelo lê: só lutas no UFC com estatísticas, puxados para um valor típico quando há pouco tempo de luta. Por isso podem diferir um pouco dos do perfil.',
                  'These are the numbers the model reads: only UFC fights with statistics, pulled toward a typical value when there is little fight time. They can differ a little from the profile’s.',
                  'Ce sont les chiffres que lit le modèle : seulement les combats UFC avec statistiques, ramenés vers une valeur typique quand il y a peu de temps de combat. Ils peuvent différer un peu de ceux du profil.',
                  'Son los números que lee el modelo: solo peleas de la UFC con estadísticas, acercados a un valor típico cuando hay poco tiempo de pelea. Pueden diferir un poco de los del perfil.',
                )}
              </p>
            ) : (
              []
            ),
          )
        ) : (
          <>
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex items-end gap-2 text-[var(--text-muted)]">
                <span className="poster-display w-6 shrink-0 text-xl text-[var(--text-muted)]/40">{n}</span>
                <span className="poster-leader border-dotted border-[var(--border-default)]" aria-hidden="true" />
                <span className="text-xs font-bold text-[var(--text-muted)]/60">--</span>
              </div>
            ))}
            <p className="text-sm font-medium leading-6 text-[var(--text-muted)]">
              {L(i18n.language, 'Simule a luta para ver os fatores que definiram o favoritismo.', 'Score the fight to see the numbers that pushed the odds, ranked.', 'Calculez le combat pour voir les chiffres qui ont fait pencher les cotes, du plus fort au plus faible.', 'Pronostica la pelea para ver los números que movieron las probabilidades, ordenados.')}
            </p>
          </>
        )}
      </div>
    </section>
  )
}

type TapeRow = { label: string; a: number | null; b: number | null; unit?: string; better: 'high' | 'low' | 'none'; pct?: boolean; digits?: number }

function TaleOfTape({ fighterA, fighterB }: { fighterA: FighterProfile | null; fighterB: FighterProfile | null }) {
  const { i18n } = useTranslation()

  const rows: TapeRow[] = [
    { label: L(i18n.language, 'Idade', 'Age', 'Âge', 'Edad'), a: fighterA?.age ?? null, b: fighterB?.age ?? null, better: 'none', digits: 0 },
    { label: L(i18n.language, 'Altura (cm)', 'Height (cm)', 'Taille (cm)', 'Estatura (cm)'), a: fighterA?.height_cm ?? null, b: fighterB?.height_cm ?? null, better: 'high', digits: 0 },
    { label: L(i18n.language, 'Envergadura (cm)', 'Reach (cm)', 'Allonge (cm)', 'Alcance (cm)'), a: fighterA?.reach_cm ?? null, b: fighterB?.reach_cm ?? null, better: 'high', digits: 0 },
    { label: L(i18n.language, 'Vitórias', 'Wins', 'Victoires', 'Victorias'), a: fighterA?.wins ?? null, b: fighterB?.wins ?? null, better: 'high' },
    { label: L(i18n.language, 'Derrotas', 'Losses', 'Défaites', 'Derrotas'), a: fighterA?.losses ?? null, b: fighterB?.losses ?? null, better: 'low' },
    { label: L(i18n.language, 'Taxa de vitória', 'Win rate', 'Taux de victoire', 'Porcentaje de victorias'), a: fighterA?.win_rate ?? null, b: fighterB?.win_rate ?? null, better: 'high', pct: true },
    { label: L(i18n.language, 'Precisão de golpes', 'Striking accuracy', 'Précision des coups', 'Precisión de golpes'), a: fighterA?.sig_str_acc ?? null, b: fighterB?.sig_str_acc ?? null, better: 'high', pct: true },
    { label: L(i18n.language, 'Golpes por minuto', 'Strikes per minute', 'Frappes par minute', 'Golpes por minuto'), a: fighterA?.sig_strikes_landed_per_min ?? null, b: fighterB?.sig_strikes_landed_per_min ?? null, better: 'high' },
    { label: L(i18n.language, 'Defesa de golpes', 'Striking defense', 'Défense des frappes', 'Defensa de golpes'), a: fighterA?.striking_defense ?? null, b: fighterB?.striking_defense ?? null, better: 'high', pct: true },
    { label: L(i18n.language, 'Precisão de quedas', 'Takedown accuracy', 'Précision des amenées', 'Precisión de derribos'), a: fighterA?.takedown_acc ?? null, b: fighterB?.takedown_acc ?? null, better: 'high', pct: true },
    { label: L(i18n.language, 'Defesa de quedas', 'Takedown defense', 'Défense des amenées', 'Defensa de derribos'), a: fighterA?.takedown_defense ?? null, b: fighterB?.takedown_defense ?? null, better: 'high', pct: true },
    { label: L(i18n.language, 'Finalizações por 15 min', 'Submissions per 15 min', 'Soumissions par 15 min', 'Sumisiones por 15 min'), a: fighterA?.submission_avg_per_15min ?? null, b: fighterB?.submission_avg_per_15min ?? null, better: 'high' },
  ]
  const ready = Boolean(fighterA && fighterB)

  return (
    <section className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-3">
        <span className="poster-display text-lg text-[var(--text-primary)]">{L(i18n.language, 'Raio-x dos lutadores', 'Tale of the tape', 'La fiche comparative', 'Comparativa de peleadores')}</span>
        <span className="hidden text-label font-bold sm:inline text-[var(--text-muted)]">{L(i18n.language, 'Destaque = vantagem', 'Highlight = edge', 'Surligné = avantage', 'Resaltado = ventaja')}</span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] border-b border-[var(--border-subtle)] text-center">
        <span className="poster-display truncate bg-[var(--red)] px-3 py-2 text-base text-white sm:text-lg" title={fighterA?.name}>{fighterA ? <TapeName name={fighterA.name} /> : L(i18n.language, 'Canto vermelho', 'Red corner', 'Coin rouge', 'Esquina roja')}</span>
        <span className="w-24 shrink-0 sm:w-40" />
        <span className="poster-display truncate bg-[var(--blue)] px-3 py-2 text-base text-white sm:text-lg" title={fighterB?.name}>{fighterB ? <TapeName name={fighterB.name} /> : L(i18n.language, 'Canto azul', 'Blue corner', 'Coin bleu', 'Esquina azul')}</span>
      </div>

      <div>
        {rows.map((row) => {
          const edge = ready ? edgeOf(row) : null
          return (
            <div key={row.label} className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-[var(--border-subtle)] last:border-b-0 py-1">
              <Cell value={row.a} row={row} winning={edge === 'a'} ready={ready} />
              <span className="w-24 shrink-0 px-1 text-center text-label font-semibold leading-tight text-[var(--text-secondary)] sm:w-40">{row.label}</span>
              <Cell value={row.b} row={row} winning={edge === 'b'} ready={ready} />
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** The surname alone on a phone, where the column is a third of the screen ("Makhachev", not "Islam Makhac..."). */
function TapeName({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/)
  const surname = parts.length > 1 ? parts.slice(1).join(' ') : name
  return (
    <>
      <span className="sm:hidden">{surname}</span>
      <span className="hidden sm:inline">{name}</span>
    </>
  )
}

function Cell({ value, row, winning, ready }: { value: number | null; row: TapeRow; winning: boolean; ready: boolean }) {
  const { i18n } = useTranslation()
  const text = !ready || value == null ? '--' : row.pct ? formatShare(value, i18n.language) : Number.isInteger(value) ? `${value}` : formatDecimal(value, row.digits ?? 1, i18n.language)
  return (
    <span className="px-2 py-1.5 text-center">
      <span className={`poster-display inline-block px-2 text-xl sm:text-2xl ${winning ? 'rounded bg-[var(--tape)] text-[var(--on-tape)]' : ready ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>{text}</span>
    </span>
  )
}

function edgeOf(row: TapeRow): 'a' | 'b' | null {
  if (row.better === 'none' || row.a == null || row.b == null || row.a === row.b) return null
  const aWins = row.better === 'high' ? row.a > row.b : row.a < row.b
  return aWins ? 'a' : 'b'
}
