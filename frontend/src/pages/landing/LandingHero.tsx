import { Countdown } from '../../shared/components/Personal'
import { track } from '@vercel/analytics'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { athletePath, athleteSlug, eventDay, fightPath } from '../../seo/athletes'
import { eventPath } from '../../seo/events'
import { FighterAvatar } from '../../shared/components/FighterAvatar'
declare const __PORTRAIT_FILES__: Record<string,string>
import './landing.css'
import { DIRECTORY_HASH } from '../../shared/data/orgs'
import { useUpcomingEvents } from '../../shared/hooks/useUpcomingEvents'

function portrait(name: string) {
  const slug = athleteSlug(name)
  const photo = __PORTRAIT_FILES__[slug]
  return '/fighter-photos/' + (photo || slug + '.webp')
}

export function LandingHero() {
  const { i18n: { language: lang } } = useTranslation()
  const { nextEvent, loading } = useUpcomingEvents()
  const mainEvent = nextEvent?.fights[0]
  const slug = nextEvent?.slug

  return (
    <>
      <h1 className="sr-only">{L(lang, 'MMA em um só lugar', 'MMA in one place', 'Le MMA au même endroit', 'El MMA en un solo lugar')}</h1>
      <section aria-labelledby="next-ufc-card" id="predictions" className="fight-poster">
        <div className="poster-copy">
          <p className="poster-label">{L(lang, 'Próximo card do UFC', 'Next UFC card', 'Prochaine carte de l’UFC', 'Próxima cartelera de la UFC')}</p>
          {nextEvent && slug ? (
            <>
              <h2 id="next-ufc-card" className="font-display">{nextEvent.name}</h2>
              {nextEvent.date && <time dateTime={nextEvent.date}>{eventDay(nextEvent.date, lang)}<Countdown start={nextEvent.date}/></time>}
              {nextEvent.location && <p className="text-sm text-slate-300">{nextEvent.location}</p>}
              <div className="poster-actions">
                {mainEvent ? (
                  <Link to={fightPath(mainEvent.fighter_1, mainEvent.fighter_2, slug)} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">
                    {L(lang, 'Ver análise da luta', 'Explore the fight', 'Voir l’analyse du combat', 'Ver análisis de la pelea')}
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : null}
                <Link
                  to={eventPath(slug)}
                  onClick={() => { if (import.meta.env.PROD) track('Next UFC card opened', { event: slug, source: 'landing' }) }}
                  className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4"
                >
                  {L(lang, 'Ver card completo', 'See full card', 'Voir la carte complète', 'Ver cartelera completa')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : (
            <>
              <h2 id="next-ufc-card" className="mt-2 text-left text-2xl font-bold" aria-busy={loading}>
                {L(lang, 'Agenda do UFC', 'UFC schedule', 'Calendrier de l’UFC', 'Calendario de UFC')}
              </h2>
              <Link to="/events" className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4">
                {L(lang, 'Consultar eventos', 'Browse events', 'Voir les événements', 'Consultar eventos')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
        {mainEvent && <div className="poster-fighters">
          {[mainEvent.fighter_1, mainEvent.fighter_2].map(name => (
            <Link key={name} to={athletePath(name)} aria-label={name}>
              <FighterAvatar priority name={name} imageUrl={portrait(name)} className="landing-fight-portrait h-full w-full" />
              <span className="poster-name font-display">{name}</span>
            </Link>
          ))}
        </div>}
      </section>
      <nav className="home-tools" aria-label={L(lang,'Atalhos','Shortcuts','Raccourcis','Accesos directos')}>
        <Link to="/mma"><span className="max-sm:sr-only">{L(lang,'Ver agenda de MMA','Open MMA schedule','Voir le calendrier MMA','Ver calendario de MMA')}</span><span aria-hidden="true" className="sm:hidden">{L(lang,'Agenda','Schedule','Agenda','Agenda')}</span> <ArrowUpRight /></Link>
        <Link to="/results">{L(lang,'Resultados','Results','Résultats','Resultados')} <ArrowUpRight /></Link>
        <Link to="/rankings">{L(lang,'Rankings','Rankings','Classements','Clasificaciones')} <ArrowUpRight /></Link>
        <Link to={{ hash: DIRECTORY_HASH }}><span className="max-sm:sr-only">{L(lang,'Explorar organizações','Explore organizations','Explorer les organisations','Explorar organizaciones')}</span><span aria-hidden="true" className="sm:hidden">{L(lang,'Explorar','Explore','Explorer','Explorar')}</span> <ArrowUpRight /></Link>
      </nav>
    </>
  )
}
