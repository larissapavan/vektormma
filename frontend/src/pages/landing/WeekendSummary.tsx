import { CardSchedule, EventTimeZoneSelect } from '../../shared/components/EventCardInfo'
import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { eventDay } from '../../seo/athletes'
import { agendaDayInZone, brasiliaTimeZone, readAgendaNationality } from '../../shared/data/agenda'
import { ORGS, type OrgId } from '../../shared/data/orgs'
import { shiftCalendarDay, weekendCardDay, weekendForDay } from '../../shared/data/weekend'
import { useRecentResults } from '../../shared/hooks/useRecentResults'
import { useSpoilers } from '../../shared/hooks/useSpoilers'
import { getMmaAgenda } from '../../shared/services/api'
import type { MmaAgendaEvent, ResultEvent } from '../../shared/types/api'
import { resultCardPath } from './landingNews'

const weekendPath = '/mma?view=weekend'

type WeekendCard = {
  key: string
  name: string
  org: string
  day: string
  startsAt?: string | null
  venueZone?: string | null
  promotionLabel?: string
  path: string
  result?: ResultEvent
}

const cardKey = (org: string, name: string, date: string | null) => JSON.stringify([org, name, date])
const brasiliaToday = () => agendaDayInZone(new Date(), brasiliaTimeZone)

export function WeekendSummary({ results, nationality, full = false, resultsLoading = false, resultsError }: {
  results: ResultEvent[] | null
  nationality: string
  full?: boolean
  resultsLoading?: boolean
  resultsError?: string | null
}) {
  const { i18n: { language: lang } } = useTranslation()
  const [today, setToday] = useState(brasiliaToday)
  const [agenda, setAgenda] = useState<{ day: string; events: MmaAgendaEvent[]; preferred: Set<string>; failed: boolean }>()
  const hideSpoilers = useSpoilers()
  const { start, end } = weekendForDay(today)

  useEffect(() => {
    const timer = window.setInterval(() => setToday(brasiliaToday()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const range = { start, end, market: 'BR' }
    const load = async (parameters: Record<string, string | boolean | number>) => {
      const limit = 200
      const first = await getMmaAgenda({ ...parameters, limit }, controller.signal)
      const events = [...first.events]
      for (let offset = limit; offset < first.total; offset += limit) {
        const next = await getMmaAgenda({ ...parameters, limit, offset }, controller.signal)
        events.push(...next.events)
      }
      return events
    }
    const upcoming = load({ ...range, upcoming: true })

    // The results API lists published bouts. The agenda catalogue identifies the athletes' nationalities.
    const preferences = nationality
      ? [load({ ...range, upcoming: true, nationality }),
          load({ ...range, start: shiftCalendarDay(start, -1), end: shiftCalendarDay(end, 1), upcoming: false, nationality })]
      : []
    void Promise.allSettled([upcoming, ...preferences]).then(([schedule, ...matching]) => {
      if (controller.signal.aborted) return
      const preferred = new Set(matching.flatMap((entry) => entry.status === 'fulfilled'
        ? entry.value.map((event) => cardKey(event.org, event.name, event.date)) : []))
      setAgenda({
        day: today,
        events: schedule.status === 'fulfilled' ? schedule.value : [],
        preferred,
        failed: schedule.status === 'rejected',
      })
    })
    return () => controller.abort()
  }, [start, end, today, nationality])

  const schedule = agenda?.day === today ? agenda : undefined
  const cards = new Map<string, WeekendCard>()
  for (const event of schedule?.events ?? []) {
    const day = weekendCardDay(event.date, event.starts_at)
    if (!day || day < today || day < start || day > end) continue
    const key = cardKey(event.org, event.name, event.date)
    cards.set(key, { key, name: event.name, org: event.org, day, path: event.path, startsAt: event.starts_at, venueZone: event.venue_time_zone, promotionLabel: event.promotion_label })
  }
  for (const result of results ?? []) {
    const day = weekendCardDay(result.date, result.starts_at)
    if (!day || day < start || day > end || !result.decided) continue
    const key = cardKey(result.org_id, result.name, result.date)
    cards.set(key, { key, name: result.name, org: result.org_id, day, path: resultCardPath(result), result })
  }

  const ordered = [...cards.values()].sort((first, second) =>
    Number(Boolean(schedule?.preferred.has(second.key))) - Number(Boolean(schedule?.preferred.has(first.key))) ||
    Number(Boolean(first.result)) - Number(Boolean(second.result)) ||
    (first.result ? second.day.localeCompare(first.day) : first.day.localeCompare(second.day)))
  const visible = full ? ordered : ordered.slice(0, 3)
  if (!full && !visible.length) return null

  const title = L(lang, 'Resumo do fim de semana', 'Weekend roundup', 'Résumé du week-end', 'Resumen del fin de semana')
  return (
    <section aria-labelledby="weekend-roundup" className="space-y-2 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        {full ? <h1 id="weekend-roundup" className="text-2xl">{title}</h1>
          : <h2 id="weekend-roundup" className="text-2xl">{title}</h2>}
        {!full ? <Link to={weekendPath} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4">
          {L(lang, 'Ver resumo completo', 'See full roundup', 'Voir le résumé complet', 'Ver resumen completo')}
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link> : null}
      </div>
      {full ? (
        <p className="text-sm text-[var(--muted)]">
          <time dateTime={start}>{eventDay(start, lang)}</time> – <time dateTime={end}>{eventDay(end, lang)}</time>
        </p>
      ) : null}
      {full && visible.some(card => card.startsAt) ? <EventTimeZoneSelect lang={lang} /> : null}
      {full && !visible.length ? <p role="status" className="text-sm text-[var(--muted)]">
        {!schedule || resultsLoading ? L(lang, 'Carregando cards…', 'Loading cards…', 'Chargement des cartes…', 'Cargando carteleras…')
          : resultsError || (schedule.failed ? L(lang, 'Não foi possível carregar a agenda.', 'Could not load the schedule.', 'Impossible de charger le calendrier.', 'No se pudo cargar el calendario.')
            : L(lang, 'Nenhum card neste período.', 'No cards in this period.', 'Aucune carte sur cette période.', 'No hay carteleras en este período.'))}
      </p> : null}
      <ul className="divide-y divide-[var(--rule)]">
        {visible.map((card) => (
          <li key={card.key}>
            <Link to={card.path} className="flex min-h-11 items-center justify-between gap-3 py-2 hover:underline">
              <div className="min-w-0">
                <strong className="block break-words">{card.name}</strong>
                <p className="text-sm text-[var(--muted)]">
                  {card.promotionLabel ?? ORGS[card.org as OrgId]?.shortName ?? card.org} · {' '}
                  {card.result ? <><time dateTime={card.day}>{eventDay(card.day, lang)}</time>{' · '}{hideSpoilers
                    ? L(lang, 'Resultados publicados', 'Results published', 'Résultats publiés', 'Resultados publicados')
                    : L(lang, `${card.result.decided} de ${card.result.total} lutas com resultado`, `${card.result.decided} of ${card.result.total} fights have results`, `${card.result.decided} combats sur ${card.result.total} avec résultat`, `${card.result.decided} de ${card.result.total} peleas con resultado`)}</>
                    : <CardSchedule date={card.day} startsAt={card.startsAt} venueZone={card.venueZone} lang={lang} showTime />}
                </p>
              </div>
              <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function WeekendPage() {
  const [nationality] = useState(readAgendaNationality)
  const { data, loading, error } = useRecentResults(14, true)
  return <WeekendSummary full nationality={nationality} results={data?.events ?? null} resultsLoading={loading} resultsError={error} />
}
