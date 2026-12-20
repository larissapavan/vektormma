import {FightNight} from "./event/FightNight"
import { Changes } from '../shared/components/Personal'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronDown, Swords } from 'lucide-react'

import { L, localeTag } from '../i18n/lang'
import { CorrectionLink, SourceLink } from '../shared/components/DataLinks'
import { CardSchedule, EventTimeZoneSelect, cardStatusLabel, fullCardLabel, officialResultsLabel } from '../shared/components/EventCardInfo'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { cardAnalysis, eventPreview, headliner, isDecision, isKnockout, isSubmission } from '../shared/data/eventText'
import { translateHometown } from '../shared/data/fightLabels'
import { mmaPath } from '../shared/data/mmaReturn'
import { formatProbability } from '../shared/data/probability'
import { useSpoilers } from '../shared/hooks/useSpoilers'
import { useEventPage } from '../shared/hooks/useEventPage'
import { useEventDay } from '../shared/hooks/useOrgData'
import { fightPath } from '../seo/athletes'
import type { EventLink, EventPage as EventPageData } from '../shared/types/api'
import { NotFound } from './NotFound'
import { EventResults } from './Results'
import { CardRadar } from './event/CardRadar'
import { UpcomingCard } from './event/UpcomingCard'

/**
 * /events/ufc-334-gane-vs-hokit: one UFC event with an address of its own, so it can be linked, shared and found. Before the
 * card it shows the model's saved picks; after it, the official results next to them and how many the model got right.
 */
export function EventPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { state } = useLocation()
  const agendaReturn = typeof state?.mmaQuery === 'string' ? mmaPath(state.mmaQuery) : null
  const { event, loading, error, refreshedAt, refresh, refreshing } = useEventPage(slug, true)
  const hideSpoilers = useSpoilers()
  const today = useEventDay()
  const { i18n: { language: lang } } = useTranslation()

  if (loading) return <LoadingSkeleton className="h-96 w-full" label={L(lang, 'Carregando', 'Loading', 'Chargement', 'Cargando')} />
  if (error && !event) return <p role="alert" className="error-note">{error}</p>
  if (!event) return <NotFound />

  const past = event.status === 'past'
  const inProgress = event.status === 'in_progress'
  const awaiting = event.status === 'upcoming' && Boolean(event.date && event.date < today)
  const announced = event.status === 'upcoming' && !awaiting
  const cardFights = event.fights.map((fight) => ({
    fight,
    a: fight.fighter_1,
    b: fight.fighter_2,
    winner: fight.outcome === 'win' ? fight.winner : null,
    method: fight.method,
    round: fight.round,
    weightClass: fight.weight_class,
    title: fight.title_fight,
    pick: fight.pick ? { winner: fight.pick.predicted_winner, probability: fight.pick.confidence } : null,
  }))
  const analysis = announced ? cardAnalysis(lang, cardFights, 'upcoming')
    : past && !hideSpoilers ? cardAnalysis(lang, cardFights, 'past') : null
  const summary = announced ? eventPreview(lang, event.name, cardFights) : []
  const pending = event.fights.filter((fight) => fight.outcome === 'pending')
  const mainEvent = announced ? headliner(event.name, cardFights, true)?.fight : undefined
  const simulation = mainEvent ? new URLSearchParams({
    a: mainEvent.fighter_1,
    b: mainEvent.fighter_2,
    event: event.name,
    record: event.slug,
  }) : null

  return (
    <article className="space-y-5 sm:space-y-7">
      <Link to={agendaReturn ?? (past ? '/results' : '/events')} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {agendaReturn ? L(lang, 'Voltar à agenda', 'Back to schedule', 'Retour au calendrier', 'Volver a la agenda')
          : past ? L(lang, 'Resultados', 'Results', 'Résultats', 'Resultados') : L(lang, 'Eventos', 'Events', 'Événements', 'Eventos')}
      </Link>

      <header className="rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] px-4 py-3 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="max-w-[32ch] break-words text-balance font-display text-[28px] font-black leading-tight sm:text-[42px]">{event.name}</h1>
            <Changes org="ufc" name={event.name} date={event.date}/>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
              <span>{cardStatusLabel(inProgress ? 'partial' : past ? 'completed' : awaiting ? 'awaiting' : 'announced', lang)}</span>
              <span className="font-normal text-[var(--muted)]">
                <span aria-hidden="true">· </span>
                {inProgress
                  ? L(lang, `${event.decided} de ${event.total} lutas com resultado`, `${event.decided} of ${event.total} fights decided`, `${event.decided} combats sur ${event.total} terminés`, `${event.decided} de ${event.total} peleas con resultado`)
                  : event.total === 1 ? L(lang, '1 luta', '1 fight', '1 combat', '1 pelea')
                    : L(lang, `${event.total} lutas`, `${event.total} fights`, `${event.total} combats`, `${event.total} peleas`)}
              </span>
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-[var(--muted)]">
              <CardSchedule date={event.date} startsAt={event.starts_at} venueZone={event.venue_time_zone} lang={lang} showTime={announced || Boolean(event.starts_at)} />
              {event.location ? <span><span aria-hidden="true">· </span>{shortLocation(event.location, lang)}</span> : null}
            </p>
            {event.starts_at ? <EventTimeZoneSelect lang={lang} /> : null}
          </div>
          {simulation ? (
            <Link to={`/predictor?${simulation}`} className="primary-action inline-flex min-h-11 items-center gap-2 px-4">
              <Swords className="h-4 w-4" aria-hidden="true" />
              {L(lang, 'Simular luta principal', 'Simulate the main event', 'Simuler le combat principal', 'Simular la pelea estelar')}
            </Link>
          ) : null}
        </div>
        <details className="group mt-1 text-sm text-[var(--muted)]">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 font-semibold hover:text-[var(--ink)] [&::-webkit-details-marker]:hidden">
            {L(lang, 'Detalhes do evento', 'Event details', 'Détails de l’événement', 'Detalles del evento')}
            <ChevronDown className="h-4 w-4 group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="border-t border-[var(--rule)] pt-2">
            {event.location ? <p>{translateHometown(event.location, lang)}</p> : null}
            <div className="flex flex-wrap items-center gap-x-4">
              <SourceLink url={event.source_url} lang={lang} />
              <CorrectionLink lang={lang} title={event.name} path={`/events/${event.slug}`} />
            </div>
          </div>
        </details>
      </header>
      {analysis && (
        <section className="mb-6 border-l-2 border-current pl-4">
          <h2 className="font-bold">{analysis.heading}</h2>
          <p className="max-w-prose text-[var(--muted)]">{analysis.paragraphs[0]}</p>
        </section>
      )}
      <FightNight checked={refreshedAt} event={event}/>

      {!past ? (
        <section className="rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-2xl">{L(lang, 'Modo Evento', 'Event mode', 'Mode événement', 'Modo evento')}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {L(lang, `${event.decided} de ${event.total} lutas com resultado publicado`, `${event.decided} of ${event.total} fights with published results`, `${event.decided} combats sur ${event.total} avec résultat publié`, `${event.decided} de ${event.total} peleas con resultado publicado`)}
              </p>
            </div>
            <button type="button" className="ghost-action min-h-11 px-3 text-sm" disabled={refreshing} onClick={refresh}>
              {L(lang, 'Atualizar card', 'Refresh card', 'Actualiser la carte', 'Actualizar cartelera')}
            </button>
          </div>
          {(inProgress || awaiting) && pending.length ? (
            <details className="mt-2 border-t border-[var(--rule)] pt-2 text-sm">
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">
                {L(lang, 'Lutas aguardando confirmação', 'Fights awaiting confirmation', 'Combats en attente de confirmation', 'Peleas pendientes de confirmación')}
              </summary>
              <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                {pending.map((fight) => <li key={`${fight.fighter_1}:${fight.fighter_2}`}>{fight.fighter_1} vs. {fight.fighter_2}</li>)}
              </ul>
            </details>
          ) : null}
          {refreshedAt ? <p role="status" className="mt-2 text-sm text-[var(--muted)]">
            {L(lang, 'Última consulta', 'Last checked', 'Dernière consultation', 'Última consulta')} · <time dateTime={refreshedAt.toISOString()}>{refreshedAt.toLocaleTimeString(localeTag(lang), { hour: '2-digit', minute: '2-digit' })}</time>
          </p> : null}
        </section>
      ) : null}

      {error ? <p role="alert" className="error-note">{error}</p> : null}
      {event.fights.length ? (
        past || inProgress || awaiting
          ? (
            <section aria-labelledby="ufc-card-results" className="space-y-4">
              <h2 id="ufc-card-results" className="section-title">{event.decided ? officialResultsLabel(lang) : fullCardLabel(lang)}</h2>
              <EventResults fights={event.fights} eventSlug={slug} eventName={event.name} />
            </section>
          )
          : <UpcomingCard key={slug} fights={event.fights} mainEvent={mainEvent} eventSlug={slug} summary={summary.join(' ')} />
      ) : (
        <p className="text-base text-[var(--muted)]">{L(lang, 'As lutas deste card ainda não foram anunciadas.', 'The fights of this card have not been announced yet.', 'Les combats de cette carte n’ont pas encore été annoncés.', 'Las peleas de esta cartelera aún no se han anunciado.')}</p>
      )}

      <CardRadar key={event.slug} event={event} lang={lang} />
      {!hideSpoilers && (past || inProgress) ? <EventRecap event={event} lang={lang} /> : null}

      {announced && event.fights.some((fight) => fight.pick) ? (
        <p className="max-w-[70ch] text-[15px] text-[var(--muted)]">
          {L(
            lang,
            'Os palpites ficam salvos antes do card e são conferidos com o resultado oficial depois. Se o modelo mudar antes da luta, o palpite é refeito.',
            'The picks are saved before the card and checked against the official result afterwards. If the model changes before the fight, the pick is made again.',
            'Les pronostics sont enregistrés avant la carte et comparés au résultat officiel ensuite. Si le modèle change avant le combat, le pronostic est refait.',
            'Los pronósticos se guardan antes de la cartelera y se comparan después con el resultado oficial. Si el modelo cambia antes de la pelea, el pronóstico se rehace.',
          )}{' '}
          <Link to="/track-record" className="font-semibold underline decoration-2 underline-offset-4">
            {L(lang, 'Ver o histórico de acertos', 'See the track record', 'Voir le bilan', 'Ver el historial de aciertos')}
          </Link>
        </p>
      ) : null}

      <EventNeighbours previous={event.previous} next={event.next} />
    </article>
  )
}

function EventRecap({ event, lang }: { event: EventPageData; lang: string }) {
  if (!event.decided) return null
  const wins = event.fights.filter((fight) => fight.outcome === 'win')
  const outcomes = [
    { label: L(lang, 'Nocautes', 'Knockouts', 'KO', 'Nocauts'), count: wins.filter((fight) => isKnockout(fight.method)).length },
    { label: L(lang, 'Finalizações', 'Submissions', 'Soumissions', 'Sumisiones'), count: wins.filter((fight) => isSubmission(fight.method)).length },
    { label: L(lang, 'Decisões', 'Decisions', 'Décisions', 'Decisiones'), count: wins.filter((fight) => isDecision(fight.method)).length },
    { label: L(lang, 'Empates', 'Draws', 'Nuls', 'Empates'), count: event.fights.filter((fight) => fight.outcome === 'draw').length },
    { label: L(lang, 'Sem resultado', 'No contests', 'Sans décision', 'Sin resultado'), count: event.fights.filter((fight) => fight.outcome === 'no_contest').length },
  ].filter(({ count }) => count > 0)
  const scored = wins.flatMap((fight) => fight.pick?.correct != null && fight.winner
    ? [{ fight, pick: fight.pick, winner: fight.winner }] : [])
    .sort((a, b) => b.pick.confidence - a.pick.confidence)
  const miss = scored.find(({ pick }) => !pick.correct && pick.confidence >= 0.7)
  const hit = scored.find(({ pick }) => pick.correct)
  const rate = event.picks_resolved ? event.picks_correct / event.picks_resolved : null
  const percentage = new Intl.NumberFormat(localeTag(lang), { style: 'percent' })
  return (
    <section id="event-recap" aria-labelledby="event-recap-heading" className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)]">
      <header className="border-b border-[var(--rule)] px-4 py-3 sm:px-6">
        <h2 id="event-recap-heading" className="text-2xl sm:text-3xl">{L(lang, 'Balanço do card', 'Card recap', 'Bilan de la carte', 'Resumen de la cartelera')}</h2>
      </header>
      <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {outcomes.length ? (
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] lg:col-start-1">
            {outcomes.map(({ label, count }) => (
              <div key={label} className="flex flex-col-reverse gap-1 rounded-md border border-[var(--rule)] bg-[var(--mat)] p-3">
                <dt className="text-sm font-medium text-[var(--muted)]">{label}</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{count}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {rate != null ? (
          <div className={`min-w-0 rounded-md border border-[var(--rule)] bg-[var(--brand-wash)] p-3.5 ${outcomes.length ? 'lg:col-start-2 lg:row-start-1' : 'lg:col-span-2'}`}>
            <h3 className="text-sm font-bold">{L(lang, 'Acertos do modelo', 'Model accuracy', 'Réussite du modèle', 'Aciertos del modelo')}</h3>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <strong className="font-display text-4xl leading-none tabular-nums">{percentage.format(rate)}</strong>
              <span className="text-sm text-[var(--muted)]">
                {L(lang, `${event.picks_correct} de ${event.picks_resolved} palpites avaliados`, `${event.picks_correct} of ${event.picks_resolved} scored picks`,
                  `${event.picks_correct} sur ${event.picks_resolved} pronostics évalués`, `${event.picks_correct} de ${event.picks_resolved} pronósticos evaluados`)}
              </span>
            </p>
            <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--rule)]">
              <div className="h-full rounded-full bg-[var(--positive)]" style={{ width: `${rate * 100}%` }} />
            </div>
          </div>
        ) : null}
      </div>
      {event.status === 'past' && (miss || hit) ? (
        <ul className={`grid border-t border-[var(--rule)] ${miss && hit ? 'sm:grid-cols-2' : ''}`}>
          {[miss, hit].map((entry, index) => entry ? (
            <li key={entry.fight.fighter_1} className="p-4 sm:p-6 [&+li]:border-t [&+li]:border-[var(--rule)] sm:[&+li]:border-l sm:[&+li]:border-t-0">
              <p className="mb-1 text-sm font-semibold text-[var(--muted)]">{index === 0
                ? L(lang, 'Maior surpresa para o modelo', 'Biggest surprise for the model', 'Plus grande surprise pour le modèle', 'Mayor sorpresa para el modelo')
                : L(lang, 'Palpite mais confiante que se confirmou', 'Most confident correct pick', 'Pronostic confirmé le plus sûr', 'Pronóstico acertado de mayor confianza')}</p>
              <Link to={fightPath(entry.fight.fighter_1, entry.fight.fighter_2, event.slug)} className="font-semibold underline underline-offset-4">
                {entry.winner}{' '}{L(lang, 'venceu', 'beat', 'a battu', 'venció a')}{' '}{entry.winner === entry.fight.fighter_1 ? entry.fight.fighter_2 : entry.fight.fighter_1}
              </Link>
              <p className="mt-1 text-sm text-[var(--muted)]">
                {L(lang, 'Palpite', 'Pick', 'Pronostic', 'Pronóstico')} · {entry.pick.predicted_winner} ({formatProbability(entry.pick.confidence)})
              </p>
            </li>
          ) : null)}
        </ul>
      ) : null}
    </section>
  )
}

/** The UFC events just before and after this one. */
function EventNeighbours({ previous, next }: { previous: EventLink | null; next: EventLink | null }) {
  const { i18n: { language: lang } } = useTranslation()
  if (!previous && !next) return null
  const item = (link: EventLink, direction: 'previous' | 'next') => (
    <Link to={`/events/${link.slug}`} className={`row-link flex min-h-11 flex-col gap-1 px-3 py-4 hover:bg-[var(--panel)] ${direction === 'next' ? 'sm:items-end sm:text-right' : ''}`}>
      <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--muted)]">
        {direction === 'previous' ? <ArrowLeft className="h-4 w-4" aria-hidden="true" /> : null}
        {direction === 'previous' ? L(lang, 'Evento anterior', 'Previous event', 'Événement précédent', 'Evento anterior') : L(lang, 'Próximo evento', 'Next event', 'Événement suivant', 'Siguiente evento')}
        {direction === 'next' ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
      </span>
      <span className="font-display text-xl font-extrabold leading-tight">{link.name}</span>
      <span className="text-[15px] text-[var(--muted)]">{formatDate(link.date, lang)}</span>
    </Link>
  )
  return (
    <nav aria-label={L(lang, 'Outros eventos', 'Other events', 'Autres événements', 'Otros eventos')} className="grid border-t-[3px] border-[var(--ink)] sm:grid-cols-2">
      {previous ? item(previous, 'previous') : <span />}
      {next ? item(next, 'next') : null}
    </nav>
  )
}

function shortLocation(location: string, lang: string): string {
  const parts = location.split(',').map((part) => part.trim())
  const place = parts.length > 2 ? [parts[0], parts.at(-1)].join(', ') : location
  return /,\s*(?:United States(?: of America)?|USA|U\.S\.A\.)$/i.test(place)
    ? place.slice(0, place.lastIndexOf(',')) + ', ' + L(lang, 'EUA', 'USA', 'États-Unis', 'EE. UU.')
    : translateHometown(place, lang)
}

function formatDate(date: string | null, lang: string): string {
  if (!date) return L(lang, 'Data a confirmar', 'Date to be confirmed', 'Date à confirmer', 'Fecha por confirmar')
  const parsed = new Date(`${date}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(localeTag(lang), { timeZone: 'UTC', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
}
