import { track } from '@vercel/analytics'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { athleteSlug, eventDay, fightPath } from '../../seo/athletes'
import { eventPath, type EventSeo } from '../../seo/events'
import { FighterAvatar } from '../../shared/components/FighterAvatar'
import { DIRECTORY_HASH } from '../../shared/data/orgs'
import { useRecentResults } from '../../shared/hooks/useRecentResults'
import { useUpcomingEvents } from '../../shared/hooks/useUpcomingEvents'

export function LandingHero() {
  const { i18n: { language: lang } } = useTranslation()
  const { nextEvent, loading } = useUpcomingEvents()
  const mainEvent = nextEvent?.fights[0]
  const slug = nextEvent?.slug

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-2 sm:pb-4">
        <div>
          <h1 className="text-left text-[clamp(2rem,4.2vw,3.65rem)] font-bold leading-tight tracking-[-0.045em]">
            {L(lang, 'MMA em um só lugar', 'MMA in one place', 'Le MMA au même endroit', 'El MMA en un solo lugar')}
          </h1>
          <p className="mt-2 max-w-[58ch] text-base leading-relaxed text-[var(--muted)]">
            {L(lang, 'Acompanhe cards, resultados e lutadores de várias organizações.', 'Follow cards, results and fighters across promotions.', 'Suivez les cartes, les résultats et les combattants de plusieurs organisations.', 'Sigue carteleras, resultados y peleadores de distintas organizaciones.')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link to="/mma" className="primary-action inline-flex items-center gap-3 px-4">
            {L(lang, 'Ver agenda de MMA', 'Open MMA schedule', 'Voir le calendrier MMA', 'Ver calendario de MMA')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link to={{ hash: DIRECTORY_HASH }} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
            {L(lang, 'Explorar organizações', 'Explore organizations', 'Explorer les organisations', 'Explorar organizaciones')}
          </Link>
        </div>
      </header>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="next-ufc-card" id="predictions" className="min-w-0 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-[var(--muted)]">
            <p className="font-semibold">{L(lang, 'Próximo card do UFC', 'Next UFC card', 'Prochaine carte de l’UFC', 'Próxima cartelera de la UFC')}</p>
            {nextEvent?.date ? <time dateTime={nextEvent.date}>{eventDay(nextEvent.date, lang)}</time> : null}
          </div>
          {nextEvent && slug ? (
            <>
              <h2 id="next-ufc-card" className="mt-2 text-left text-2xl font-bold leading-tight sm:text-3xl">{nextEvent.name}</h2>
              {mainEvent ? (
                <ul className="mt-4 grid grid-cols-2 divide-x divide-[var(--rule)] overflow-hidden rounded-[var(--radius-control)] border border-[var(--rule)] bg-[var(--panel-hover)]">
                  {[mainEvent.fighter_1, mainEvent.fighter_2].map((name) => (
                    <li key={name} className="min-w-0 py-2 text-center">
                      <FighterAvatar name={name} imageUrl={`/fighter-photos/${athleteSlug(name)}.webp`} className="landing-fight-portrait mx-auto h-20 w-full sm:h-28" />
                      <p className="px-1 pt-2 text-sm font-semibold leading-tight">{name}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-x-5">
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
        </section>
        <RecentCards />
      </div>
    </>
  )
}

type RecentCardLink = { slug: string; name: string; date: string }

const RECENT_RESULTS_DAYS = 30

function RecentCards() {
  const { i18n: { language: lang } } = useTranslation()
  const { data } = useRecentResults(RECENT_RESULTS_DAYS)
  const [publishedCards, setPublishedCards] = useState<RecentCardLink[]>([])

  useEffect(() => {
    let active = true
    const today = new Date()
    const latest = today.toISOString().slice(0, 10)
    today.setUTCDate(today.getUTCDate() - (RECENT_RESULTS_DAYS - 1))
    const earliest = today.toISOString().slice(0, 10)
    void import('../../seo/events.json').then(({ default: index }) => {
      if (!active) return
      setPublishedCards((index as EventSeo[]).flatMap(({ slug, name, date, status }) =>
        date && status !== 'upcoming' && date >= earliest && date <= latest ? [{ slug, name, date }] : [],
      ))
    }).catch(() => { /* Results from the API are still available. */ })
    return () => { active = false }
  }, [])

  const bySlug = new Map(publishedCards.map((event) => [event.slug, event]))
  for (const { org_id, slug, name, date, decided } of data?.events ?? []) {
    if (org_id === 'ufc' && slug && decided > 0) bySlug.set(slug, { slug, name, date })
  }
  const events = [...bySlug.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)

  return (
    <section aria-labelledby="landing-recent-results" className="rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-5">
      <h2 id="landing-recent-results" className="text-left text-xl font-bold">
        {L(lang, 'Resultados recentes', 'Recent results', 'Résultats récents', 'Resultados recientes')}
      </h2>
      {events.length > 0 ? (
        <ul className="mt-2 divide-y divide-[var(--rule)]">
          {events.map((event) => (
            <li key={event.slug}>
              <Link to={eventPath(event.slug)} className="group flex min-h-14 items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="block font-semibold underline-offset-4 group-hover:underline">{event.name}</span>
                  <time className="text-xs text-[var(--muted)]" dateTime={event.date}>{eventDay(event.date, lang)}</time>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted)]" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <Link to="/results" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
        {L(lang, 'Ver todos os resultados', 'See all results', 'Voir tous les résultats', 'Ver todos los resultados')}
      </Link>
    </section>
  )
}
