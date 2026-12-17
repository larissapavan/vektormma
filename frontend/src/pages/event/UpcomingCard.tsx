import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { track } from '@vercel/analytics'

import { L } from '../../i18n/lang'
import { fightPath } from '../../seo/athletes'
import { FighterAvatar } from '../../shared/components/FighterAvatar'
import { fullCardLabel, modelPredictionsLabel } from '../../shared/components/EventCardInfo'
import { cardSegmentLabel, groupByCardSegment } from '../../shared/data/cardSegments'
import { getDivisionName } from '../../shared/data/divisions'
import { edgeLabel, formatProbabilityPair, isEvenProbability } from '../../shared/data/probability'
import { normalizeFighterName } from '../../shared/hooks/useFighterImages'
import { useFighterLookup } from '../../shared/hooks/useFighterLookup'
import type { ResultFight } from '../../shared/types/api'
import { SavedPredictionFactors } from './SavedPredictionFactors'

export function UpcomingCard({ fights, mainEvent, eventSlug, summary }: {
  fights: ResultFight[]; mainEvent?: ResultFight; eventSlug: string; summary: string
}) {
  const { i18n: { language: lang } } = useTranslation()
  const lookup = useFighterLookup()
  const remaining = fights.filter((fight) => fight !== mainEvent)
  const grouped = groupByCardSegment(fights)
  const groups = (grouped?.map((group) => ({ ...group, fights: group.fights.filter((fight) => fight !== mainEvent) }))
    ?? [{ segment: null, fights: remaining }])
    .filter((group) => group.fights.length)
    .map((group) => ({
      ...group,
      id: `fight-card-${group.segment ?? 'other'}`,
      label: grouped ? cardSegmentLabel(group.segment, lang) : L(lang, 'Demais lutas', 'Other fights', 'Autres combats', 'Otras peleas'),
    }))
  const mainLabel = L(lang, 'Luta principal', 'Main event', 'Combat principal', 'Pelea estelar')
  const shortcutClass = 'inline-flex min-h-11 items-center border border-[var(--rule)] px-3 text-sm font-bold hover:bg-[var(--panel)]'

  return (
    <section aria-labelledby="card-predictions" className="space-y-4 sm:space-y-5">
      <h2 id="card-predictions" className="sr-only">
        {L(lang, 'Previsões do card', 'Card predictions', 'Prédictions de la carte', 'Predicciones de la cartelera')}
      </h2>
      {groups.length ? (
        <nav aria-label={L(lang, 'Partes do card', 'Card sections', 'Sections de la carte', 'Secciones de la cartelera')} className="flex flex-wrap gap-2">
          {mainEvent ? <a href="#fight-card-headliner" className={shortcutClass}>{mainLabel}</a> : null}
          {groups.map(({ id, label }) => <a key={id} href={`#${id}`} className={shortcutClass}>{label}</a>)}
        </nav>
      ) : null}
      {mainEvent ? (
        <ul id="fight-card-headliner" tabIndex={-1} className="scroll-mt-24">
          <UpcomingFight
            fight={mainEvent}
            eventSlug={eventSlug}
            featuredPhotos={[lookup(mainEvent.fighter_1)?.image_url ?? null, lookup(mainEvent.fighter_2)?.image_url ?? null]}
          />
        </ul>
      ) : null}
      {summary ? <p className="max-w-[80ch] text-sm leading-relaxed text-[var(--muted)] sm:text-base">{summary}</p> : null}
      {groups.length ? (
        <header>
          <h2 className="section-title">{fullCardLabel(lang)}</h2>
          {remaining.some((fight) => fight.pick) ? <p className="text-sm text-[var(--muted)]">{modelPredictionsLabel(lang)}</p> : null}
        </header>
      ) : null}
      {groups.map(({ id, label, fights: bouts }) => (
        <div key={id}>
          <h3 id={id} tabIndex={-1} className="scroll-mt-24 border-b border-[var(--ink)] pb-2 text-lg sm:text-xl">{label}</h3>
          <ul className="divide-y divide-[var(--rule)] border-b border-[var(--rule)]">
            {bouts.map((fight) => (
              <UpcomingFight key={fightPath(fight.fighter_1, fight.fighter_2)} fight={fight} eventSlug={eventSlug} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}

function UpcomingFight({ fight, eventSlug, featuredPhotos }: {
  fight: ResultFight; eventSlug: string; featuredPhotos?: [string | null, string | null]
}) {
  const { i18n: { language: lang } } = useTranslation()
  const { fighter_1: a, fighter_2: b, pick } = fight
  const [expanded, setExpanded] = useState(false)
  const explanationId = useId()
  const winner = normalizeFighterName(pick?.predicted_winner ?? '')
  const confidence = pick?.confidence
  const validPick = confidence != null && confidence >= 0.5 && confidence <= 1
  const probabilityA = validPick && winner === normalizeFighterName(a) ? confidence
    : validPick && winner === normalizeFighterName(b) ? 1 - confidence
      : null
  const savedOdds = probabilityA == null ? null : formatProbabilityPair(probabilityA, 1 - probabilityA)
  const corners = [
    { name: a, chance: savedOdds?.[0], color: 'text-[var(--red-text)]' },
    { name: b, chance: savedOdds?.[1], color: 'text-[var(--blue-text)]' },
  ]
  const buttonLabel = L(lang, 'Por que essa previsão?', 'Why this prediction?', 'Pourquoi cette prédiction ?', '¿Por qué esta predicción?')
  const analysisLink = (
    <Link to={fightPath(a, b, eventSlug)} onClick={() => { if (import.meta.env.PROD) track('UFC fight analysis opened', { event: eventSlug }) }}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4">
      {L(lang, 'Ver a análise da luta', 'See the fight analysis', 'Voir l’analyse du combat', 'Ver el análisis de la pelea')}
      <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
    </Link>
  )

  function toggleExplanation() {
    setExpanded(!expanded)
    if (expanded) return
    if (import.meta.env.PROD) track('UFC pick explanation opened', { event: eventSlug })
  }

  return (
    <li className={featuredPhotos ? 'min-w-0 border border-[var(--rule)] bg-[var(--panel)]' : 'min-w-0'}>
      <div className={featuredPhotos ? 'px-3 pt-3 sm:px-5 sm:pt-4' : 'px-1 pt-2.5 sm:px-3'}>
        {featuredPhotos ? <h3 className="mb-1 text-lg">{L(lang, 'Luta principal', 'Main event', 'Combat principal', 'Pelea estelar')}</h3> : null}
        {fight.weight_class || fight.title_fight ? (
          <p className="mb-2 text-xs font-semibold text-[var(--muted)] sm:text-sm">
            {[fight.weight_class && getDivisionName(fight.weight_class, lang), fight.title_fight && L(lang, 'Luta pelo cinturão', 'Title fight', 'Combat pour le titre', 'Pelea por el título')].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        <div className={featuredPhotos ? 'grid grid-cols-2 gap-2 sm:gap-4' : 'grid grid-cols-2 divide-x divide-[var(--rule)]'}>
          {corners.map(({ name, chance, color }, index) => (
            <div key={name} className={featuredPhotos
              ? `flex min-w-0 flex-col gap-2 border border-[var(--rule)] bg-[var(--mat)] p-2.5 sm:flex-row sm:items-center sm:gap-4 sm:p-3 ${index ? 'items-end text-right sm:flex-row-reverse' : 'items-start'}`
              : `flex min-w-0 items-baseline justify-between gap-2 ${index ? 'flex-row-reverse pl-2 text-right sm:pl-4' : 'pr-2 sm:pr-4'}`}>
              {featuredPhotos ? (
                <FighterAvatar name={name} imageUrl={featuredPhotos[index]} className="h-12 w-12 sm:h-20 sm:w-20" />
              ) : null}
              <div className={featuredPhotos ? 'min-w-0 max-sm:flex max-sm:flex-1 max-sm:flex-col max-sm:justify-between' : 'contents'}>
                <p className={`min-w-0 break-words font-bold ${featuredPhotos ? 'text-base leading-tight sm:text-2xl' : 'text-sm leading-snug sm:text-base'}`}>{name}</p>
                {chance != null ? (
                  <p className={`shrink-0 font-display font-black leading-none tabular-nums ${featuredPhotos ? 'mt-1 text-[30px] sm:text-[42px]' : 'text-base sm:text-xl'} ${color}`}>{chance}</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
        {probabilityA == null ? (
          <p className="mt-3 text-sm text-[var(--muted)]">{L(lang, 'Previsão pendente', 'Prediction pending', 'Pronostic en attente', 'Pronóstico pendiente')}</p>
        ) : featuredPhotos ? (
          <>
            <div aria-hidden="true" className="mt-2.5 flex h-1.5 overflow-hidden bg-[var(--blue-deep)]">
              <span className="bg-[var(--red-deep)]" style={{ width: `${probabilityA * 100}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-[var(--muted)] sm:text-sm">
              {modelPredictionsLabel(lang)}
              {isEvenProbability(probabilityA) ? '' : ` · ${edgeLabel(Math.max(probabilityA, 1 - probabilityA), lang)}`}
            </p>
          </>
        ) : null}
      </div>
      <div className={`flex flex-wrap items-center justify-between gap-x-4 ${featuredPhotos ? 'mt-2 border-t border-[var(--rule)] px-3 sm:px-5' : 'px-1 sm:px-3'}`}>
        {probabilityA != null ? (
          <button type="button" aria-expanded={expanded} aria-controls={explanationId} onClick={toggleExplanation}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-bold underline-offset-4 hover:underline">
            {buttonLabel}
            <ChevronDown aria-hidden="true" className={`h-4 w-4 ${expanded ? 'rotate-180' : ''}`} />
          </button>
        ) : analysisLink}
      </div>
      {probabilityA != null ? (
        <div id={explanationId} hidden={!expanded} className="space-y-3 border-t border-[var(--rule)] bg-[var(--mat)] p-4 sm:p-5">
          <SavedPredictionFactors snapshot={pick?.snapshot} lang={lang} />
          <Link to={`/predictor?${new URLSearchParams({ a, b, record: eventSlug })}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
            {L(lang, 'Simular hoje', 'Simulate today', 'Simuler aujourd’hui', 'Simular hoy')}
          </Link>
          <div className="flex flex-wrap gap-x-5">{analysisLink}</div>
        </div>
      ) : null}
    </li>
  )
}
