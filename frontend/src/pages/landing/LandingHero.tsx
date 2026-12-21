import { Countdown } from '../../shared/components/Personal'
import { track } from '@vercel/analytics'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { athletePath, athleteSlug, fightPath } from '../../seo/athletes'
import { eventPath } from '../../seo/events'
import { CardSchedule, EventTimeZoneSelect } from '../../shared/components/EventCardInfo'
import { FighterAvatar } from '../../shared/components/FighterAvatar'
declare const __PORTRAIT_FILES__: Record<string,string>
import { useUpcomingPicks } from '../../shared/hooks/useUpcomingPicks'
import { formatProbabilityPair } from '../../shared/data/probability'
import './landing.css'
import { agendaNationalityId, agendaShortcutPath } from '../../shared/data/agenda'
import { DIRECTORY_HASH } from '../../shared/data/orgs'
import { featuredCardFight } from '../../shared/data/cardSegments'
import { useUpcomingEvents } from '../../shared/hooks/useUpcomingEvents'
import type { ResultEvent } from '../../shared/types/api'
import { featuredResult, resultCardPath } from './landingNews'

function portrait(name: string) {
  const slug = athleteSlug(name)
  const photo = __PORTRAIT_FILES__[slug]
  return '/fighter-photos/' + (photo || slug + '.webp')
}

export function LandingHero({ results, today, resultsLoading, nationality }: { nationality?:string|null; resultsLoading?: boolean; results: ResultEvent[]; today: string }) {
  const { i18n: { language: lang } } = useTranslation()
  const { nextEvent, loading, error } = useUpcomingEvents()
  const featured = featuredResult(results, today, nextEvent)
  const slug = nextEvent?.slug
  const mainEvent = !featured && !resultsLoading && slug && nextEvent
    ? featuredCardFight(nextEvent.name, nextEvent.fights, (fight) => ({ a: fight.fighter_1, b: fight.fighter_2 }), true)
    : undefined
  const pickFor = useUpcomingPicks('ufc', Boolean(mainEvent))
  const pick = mainEvent && nextEvent ? pickFor(nextEvent.name, mainEvent.fighter_1, mainEvent.fighter_2) : undefined
  const labels = pick && formatProbabilityPair(pick.fighter_1_probability, 1 - pick.fighter_1_probability)

  const waiting = resultsLoading || (loading && !featured)
  return (
    <>
      <h1 className="sr-only">{L(lang, 'MMA em um só lugar', 'MMA in one place', 'Le MMA au même endroit', 'El MMA en un solo lugar')}</h1>
      <section aria-labelledby="next-ufc-card" id="predictions" className={mainEvent ? 'fight-poster' : 'fight-poster fight-poster-single'}>
        <div className="poster-copy">
          {waiting ? (
            <h2 id="next-ufc-card" className="motion-safe:animate-pulse"><span role="status" aria-busy="true">
              {L(lang,'Carregando eventos…','Loading events…','Chargement des événements…','Cargando eventos…')}
            </span></h2>
          ) : <>
          <p className="poster-label">{featured
            ? featured.decided < featured.total
              ? L(lang, 'Resultados parciais', 'Partial results', 'Résultats partiels', 'Resultados parciales')
              : L(lang, 'Últimos resultados', 'Latest results', 'Derniers résultats', 'Últimos resultados')
            : !nextEvent || !slug ? 'UFC' : L(lang, 'Próximo card do UFC', 'Next UFC card', 'Prochaine carte de l’UFC', 'Próxima cartelera de la UFC')}</p>
          {featured ? (
            <>
              <h2 id="next-ufc-card" className="font-display">{featured.name}</h2>
              <p><CardSchedule date={featured.date} startsAt={featured.starts_at} venueZone={featured.venue_time_zone} lang={lang} /> · {featured.org_name}</p>
              <p className="result-count mt-2 text-sm text-slate-300">
                {L(lang, `${featured.decided} de ${featured.total} lutas com resultado`, `${featured.decided} of ${featured.total} fights have results`, `${featured.decided} combats sur ${featured.total} avec résultat`, `${featured.decided} de ${featured.total} peleas con resultado`)}
              </p>
              <div className="poster-actions">
                <Link to={resultCardPath(featured)} className="poster-primary inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
                  {L(lang, 'Ver resultados', 'See results', 'Voir les résultats', 'Ver resultados')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : !resultsLoading && nextEvent && slug ? (
            <>
              <h2 id="next-ufc-card" className="font-display">{nextEvent.name}</h2>
              <p><CardSchedule date={nextEvent.date} startsAt={nextEvent.starts_at} venueZone={nextEvent.venue_time_zone} lang={lang} showTime /></p>
              {nextEvent.starts_at ? <Countdown start={nextEvent.starts_at} /> : null}
              {nextEvent.location && <p className="text-sm text-slate-300">{nextEvent.location}</p>}
              {nextEvent.starts_at ? <EventTimeZoneSelect lang={lang} className="mt-2" /> : null}
              <div className="poster-actions">
                <Link
                  to={eventPath(slug)}
                  onClick={() => { if (import.meta.env.PROD) track('Next UFC card opened', { event: slug, source: 'landing' }) }}
                  className="poster-primary inline-flex min-h-11 items-center gap-2 text-sm font-semibold"
                >
                  {L(lang, 'Ver card completo', 'See full card', 'Voir la carte complète', 'Ver cartelera completa')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {mainEvent ? (
                  <Link to={fightPath(mainEvent.fighter_1, mainEvent.fighter_2, slug)} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">
                    {L(lang, 'Ver análise da luta', 'Explore the fight', 'Voir l’analyse du combat', 'Ver análisis de la pelea')}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <h2 id="next-ufc-card" className="mt-2 text-left text-2xl font-bold" aria-busy={loading || resultsLoading}>
                {L(lang, 'Agenda do UFC', 'UFC schedule', 'Calendrier de l’UFC', 'Calendario de UFC')}
              </h2>
              {error && <p role="status">{error}</p>}
              <Link to="/events" className="poster-primary mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
                {L(lang, 'Consultar eventos', 'Browse events', 'Voir les événements', 'Consultar eventos')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          )}
          </>}
        </div>
        {featured && !waiting && (
          <div className="result-mark" aria-hidden="true">
            <strong>{featured.decided}<span>/{featured.total}</span></strong>
            <span>{L(lang, 'Lutas com resultado', 'Fights decided', 'Combats terminés', 'Peleas resueltas')}</span>
          </div>
        )}
        {mainEvent && <div className="match-stage">
          <div className="poster-fighters">
            {[mainEvent.fighter_1, mainEvent.fighter_2].map(name => (
              <Link key={name} to={athletePath(name)} aria-label={name}>
                <FighterAvatar priority name={name} imageUrl={portrait(name)} className="landing-fight-portrait h-full w-full" />
                <span className="poster-name font-display">{name}</span>
              </Link>
            ))}
          </div>
          {pick && labels && (
            <div className="forecast">
              <div><b>{labels[0]}</b><span>{L(lang, 'Chance de vitória', 'Win probability', 'Probabilité de victoire', 'Probabilidad de victoria')}</span><b>{labels[1]}</b></div>
              <div className="forecast-track" aria-hidden="true"><i style={{ width: pick.fighter_1_probability * 100 + '%' }} /></div>
            </div>
          )}
        </div>}
      </section>
      {featured && nextEvent?.date && slug && nextEvent.date > today && (
        <Link className="on-deck" to={eventPath(slug)}>
          <span>{L(lang, 'Próximo evento', 'Next event', 'Prochain événement', 'Próximo evento')}</span>
          <strong>{nextEvent.name}</strong>
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      )}
      <nav className="home-tools" aria-label={L(lang,'Atalhos','Shortcuts','Raccourcis','Accesos directos')}>
        <Link to={slug ? eventPath(slug) + "#fight-night" : "/events"}>Fight Night <ArrowUpRight /></Link>
        <Link to={agendaShortcutPath()}><span className="max-sm:sr-only">{L(lang,'Ver agenda de MMA','Open MMA schedule','Voir le calendrier MMA','Ver calendario de MMA')}</span><span aria-hidden="true" className="sm:hidden">{L(lang,'Agenda','Schedule','Agenda','Agenda')}</span> <ArrowUpRight /></Link>
        <Link to="/results">{L(lang,'Resultados','Results','Résultats','Resultados')} <ArrowUpRight /></Link>
        <Link to="/rankings">{L(lang,'Rankings','Rankings','Classements','Clasificaciones')} <ArrowUpRight /></Link>
        <Link to={{ hash: DIRECTORY_HASH }}><span className="max-sm:sr-only">{L(lang,'Explorar organizações','Explore organizations','Explorer les organisations','Explorar organizaciones')}</span><span aria-hidden="true" className="sm:hidden">{L(lang,'Explorar','Explore','Explorer','Explorar')}</span> <ArrowUpRight /></Link>
        <Link to={{ pathname: '/mma', search: nationality ? `?nationality=${nationality}` : '', hash: `#${agendaNationalityId}` }}>
          <span className="max-sm:sr-only">{L(lang, 'Agenda por nacionalidade', 'Schedule by nationality', 'Calendrier par nationalité', 'Calendario por nacionalidad')}</span>
          <span className="sm:hidden" aria-hidden="true">{L(lang, 'Por país', 'By country', 'Par pays', 'Por país')}</span>
          <ArrowUpRight />
        </Link>
      </nav>
    </>
  )
}
