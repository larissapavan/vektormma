import {Report} from './event/Report'
import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import series from '../seo/seriesIndex'
import { seriesBody } from '../seo/rivalries'
import { useSpoilers } from '../shared/hooks/useSpoilers'
import { L, splitLangPath, uiLang } from '../i18n/lang'
import { athleteSlug, fightPath, splitFightSlug } from '../seo/athletes'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { useEventPage } from '../shared/hooks/useEventPage'
import { useFighters } from '../shared/hooks/useFighters'
import type { EventPage, ResultFight } from '../shared/types/api'
import { Predictor } from './Predictor'
import { NotFound } from './NotFound'
import { RecordedFightSummary } from './event/RecordedFightSummary'
import { SavedPredictionFactors } from './event/SavedPredictionFactors'

/**
 * A link from a specific card opens its saved prediction. A pair-only URL still opens the simulator.
 */
export function FightPage() {
  const { pair } = useParams<{ pair: string }>()
  const [params] = useSearchParams()
  const eventSlug = params.get('event')
  if (eventSlug) return <RecordedFight pair={pair} eventSlug={eventSlug} />
  return <>{pair && <History pair={pair} />}<FightSimulation pair={pair} /></>
}

function History({ pair }: { pair: string }) {
  const { i18n } = useTranslation()
  const hidden = useSpoilers()
  const parts = splitFightSlug(pair)
  const matches = series['/fight/' + pair] ?? (parts && series['/fight/' + parts[1] + '-vs-' + parts[0]])
  if (!matches) return null
  const story = seriesBody(uiLang(i18n.language), matches)
  return (
    <section className="mx-auto mb-8 max-w-6xl border-b border-[var(--rule)] py-6">
      <h2 className="text-2xl font-bold">{story.title}</h2>
      {story.sections.slice(hidden ? 1 : 0).map(section => (
        <div key={section.heading} className="mt-4">
          <h3 className="font-bold">{section.heading}</h3>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {section.links.map(link => (
              <li key={link.href}><Link className="underline underline-offset-4" to={splitLangPath(link.href).path}>{link.label}</Link></li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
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
  const simulation = new URLSearchParams({ a: fight.fighter_1, b: fight.fighter_2, record: event.slug })
  return (
    <article className="space-y-5">
      <Link to={`/events/${event.slug}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{event.name}</Link>
      <PageHeader title={`${fight.fighter_1} vs. ${fight.fighter_2}`} />
      {event.date&&<Link className="underline" to={'/bout?'+new URLSearchParams({org:'ufc',event:event.name,day:event.date,a:fight.fighter_1,b:fight.fighter_2})}>{L(lang,'Histórico pré-luta','Pre-fight history','Historique avant le combat','Historial previo')} ↗</Link>}
      <RecordedFightSummary fight={fight} lang={lang} />
      <Report key={event.slug+fight.fighter_1+fight.fighter_2} fight={fight} lang={lang} event={event.name}/>
      {pick ? <SavedPredictionFactors snapshot={pick.snapshot} lang={lang} /> : null}
      <Link to={`/predictor?${simulation}`} className="primary-action inline-flex min-h-11 items-center px-4">
        {L(lang, 'Simular hoje', 'Simulate today', 'Simuler aujourd’hui', 'Simular hoy')}
      </Link>
    </article>
  )
}
