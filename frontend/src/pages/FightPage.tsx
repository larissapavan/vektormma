import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L, localeTag } from '../i18n/lang'
import { athleteSlug, fightPath, splitFightSlug } from '../seo/athletes'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { fightSummary } from '../shared/data/orgFormat'
import { formatProbability } from '../shared/data/probability'
import { useEventPage } from '../shared/hooks/useEventPage'
import { useFighters } from '../shared/hooks/useFighters'
import type { EventPage, ResultFight } from '../shared/types/api'
import { Predictor } from './Predictor'
import { NotFound } from './NotFound'
import { SavedPredictionFactors } from './event/SavedPredictionFactors'

/**
 * A link from a specific card opens its saved prediction. A pair-only URL still opens the simulator.
 */
export function FightPage() {
  const { pair } = useParams<{ pair: string }>()
  const [params] = useSearchParams()
  const eventSlug = params.get('event')
  if (eventSlug) return <RecordedFight pair={pair} eventSlug={eventSlug} />
  return <FightSimulation pair={pair} />
}

function FightSimulation({ pair }: { pair?: string }) {
  const { fighters, loading } = useFighters()
  const names = useMemo(() => {
    const slugs = pair ? splitFightSlug(pair) : null
    if (!slugs) return null
    const bySlug = new Map(fighters.map((fighter) => [athleteSlug(fighter.name), fighter.name]))
    const [a, b] = [bySlug.get(slugs[0]), bySlug.get(slugs[1])]
    return a && b ? { a, b } : null
  }, [fighters, pair])

  if (names) return <Predictor preset={names} />
  if (loading) return <LoadingSkeleton className="h-96 w-full" label="Loading" />
  return <NotFound />
}

function RecordedFight({ pair, eventSlug }: { pair?: string; eventSlug: string }) {
  const { i18n: { language: lang } } = useTranslation()
  const { event, loading, error } = useEventPage(eventSlug)
  if (loading) return <LoadingSkeleton className="h-96 w-full" />
  if (error) return <p role="alert" className="error-note">{error}</p>
  const fight = event?.fights.find((bout) =>
    fightPath(bout.fighter_1, bout.fighter_2) === `/fight/${pair}` ||
    fightPath(bout.fighter_2, bout.fighter_1) === `/fight/${pair}`,
  )
  return event && fight ? <FightRecord event={event} fight={fight} lang={lang} /> : <NotFound />
}

function FightRecord({ event, fight, lang }: { event: EventPage; fight: ResultFight; lang: string }) {
  const { pick } = fight
  const simulation = new URLSearchParams({ a: fight.fighter_1, b: fight.fighter_2 })
  const date = pick?.logged_at ? new Date(`${pick.logged_at}T00:00:00Z`) : null
  const savedAt = date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString(localeTag(lang), { dateStyle: 'long', timeZone: 'UTC' })
    : null
  const method = fightSummary(fight, lang)
  const result = fight.outcome === 'win' && fight.winner
    ? [fight.winner, method].filter(Boolean).join(' · ')
    : fight.outcome === 'draw'
      ? L(lang, 'Empate', 'Draw', 'Match nul', 'Empate')
      : fight.outcome === 'no_contest'
        ? L(lang, 'Sem resultado (NC)', 'No contest', 'Sans résultat (NC)', 'Sin resultado (NC)')
        : L(lang, 'Aguardando resultado', 'Awaiting result', 'En attente du résultat', 'En espera del resultado')
  return (
    <article className="space-y-5">
      <Link to={`/events/${event.slug}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{event.name}</Link>
      <PageHeader title={`${fight.fighter_1} vs. ${fight.fighter_2}`} />
      <dl className="grid gap-3 sm:grid-cols-2">
        <div className="border border-[var(--rule)] bg-[var(--panel)] p-4">
          <dt className="text-sm font-semibold text-[var(--muted)]">{L(lang, 'Previsão pré-luta', 'Pre-fight prediction', 'Pronostic d’avant-combat', 'Predicción previa')}</dt>
          <dd className="mt-1 text-xl font-bold">{pick ? `${pick.predicted_winner} · ${formatProbability(pick.confidence)}` : L(lang, 'Sem previsão registrada', 'No saved prediction', 'Aucun pronostic enregistré', 'Sin predicción registrada')}</dd>
          {savedAt ? <dd className="text-sm text-[var(--muted)]"><time dateTime={pick?.logged_at ?? undefined}>{savedAt}</time></dd> : null}
          {pick?.model ? <dd className="text-sm text-[var(--muted)]">{L(lang, 'Versão do modelo', 'Model version', 'Version du modèle', 'Versión del modelo')} · {pick.model}</dd> : null}
        </div>
        <div className="border border-[var(--rule)] bg-[var(--panel)] p-4">
          <dt className="text-sm font-semibold text-[var(--muted)]">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</dt>
          <dd className="mt-1 text-lg font-bold">{result}</dd>
        </div>
      </dl>
      {pick ? <SavedPredictionFactors snapshot={pick.snapshot} lang={lang} /> : null}
      <Link to={`/predictor?${simulation}`} className="primary-action inline-flex min-h-11 items-center px-4">
        {L(lang, 'Simular hoje', 'Simulate today', 'Simuler aujourd’hui', 'Simular hoy')}
      </Link>
    </article>
  )
}
