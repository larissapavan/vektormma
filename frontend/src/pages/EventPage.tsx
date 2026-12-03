import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, MapPin, Swords } from 'lucide-react'

import i18n from '../i18n'
import { L, localeTag } from '../i18n/lang'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { eventPreview, eventRecap, headliner } from '../shared/data/eventText'
import { translateHometown } from '../shared/data/fightLabels'
import { fightSummary } from '../shared/data/orgFormat'
import { formatProbability } from '../shared/data/probability'
import { getEventPage } from '../shared/services/api'
import type { EventLink, EventPage as EventPageData, ResultFight } from '../shared/types/api'
import { NotFound } from './NotFound'
import { ResultsTable } from './Results'
import { UpcomingCard } from './event/UpcomingCard'

/**
 * /events/ufc-334-gane-vs-hokit: one UFC event with an address of its own, so it can be linked, shared and found. Before the
 * card it shows the model's saved picks; after it, the official results next to them and how many the model got right.
 */
export function EventPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { event, loading, error } = useEventPage(slug)
  const { i18n: { language: lang } } = useTranslation()

  if (loading) return <LoadingSkeleton className="h-96 w-full" label={L(lang, 'Carregando', 'Loading', 'Chargement', 'Cargando')} />
  if (error) return <p role="alert" className="error-note">{error}</p>
  if (!event) return <NotFound />

  const past = event.status === 'past'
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
  const summary = past ? eventRecap(lang, event.name, cardFights) : eventPreview(lang, event.name, cardFights)
  const mainEvent = past ? undefined : headliner(event.name, cardFights, true)?.fight
  const simulation = mainEvent ? new URLSearchParams({
    a: mainEvent.fighter_1,
    b: mainEvent.fighter_2,
    event: event.name,
  }) : null

  return (
    <article className="space-y-5 sm:space-y-7">
      <Link to={past ? '/results' : '/events'} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {past ? L(lang, 'Resultados', 'Results', 'Résultats', 'Resultados') : L(lang, 'Eventos', 'Events', 'Événements', 'Eventos')}
      </Link>

      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-[var(--rule)] pb-4 sm:pb-5">
        <div className="min-w-0">
          {past ? <p className="text-sm font-bold text-[var(--muted)]">
            {L(lang, 'Card encerrado', 'Card completed', 'Carte terminée', 'Cartelera finalizada')}
          </p> : null}
          <h1 className="mt-1 max-w-[30ch] text-balance font-display text-[28px] font-black leading-tight sm:text-[42px]">{event.name}</h1>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" aria-hidden="true" />
              {event.date ? <time dateTime={event.date}>{formatDate(event.date, lang)}</time> : formatDate(null, lang)}
            </span>
            {event.location ? (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {translateHometown(event.location, lang)}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <Swords className="h-4 w-4" aria-hidden="true" />
              {event.total === 1 ? L(lang, '1 luta', '1 fight', '1 combat', '1 pelea') : L(lang, `${event.total} lutas`, `${event.total} fights`, `${event.total} combats`, `${event.total} peleas`)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {simulation ? (
            <Link to={`/predictor?${simulation}`} className="primary-action inline-flex min-h-11 items-center gap-2 px-4">
              <Swords className="h-4 w-4" aria-hidden="true" />
              {L(lang, 'Simular luta principal', 'Simulate the main event', 'Simuler le combat principal', 'Simular la pelea estelar')}
            </Link>
          ) : null}
        </div>
      </header>

      {past && event.picks_resolved ? (
        <p className="font-display text-3xl font-extrabold leading-tight sm:text-4xl">
          {L(
            lang,
            `O modelo acertou ${event.picks_correct} de ${event.picks_resolved} palpites registrados antes do card.`,
            `The model got ${event.picks_correct} of ${event.picks_resolved} picks right, saved before the card.`,
            `Le modèle a eu raison sur ${event.picks_correct} des ${event.picks_resolved} pronostics enregistrés avant la carte.`,
            `El modelo acertó ${event.picks_correct} de ${event.picks_resolved} pronósticos registrados antes de la cartelera.`,
          )}
        </p>
      ) : null}

      {past && summary.length ? <p className="max-w-[70ch] text-base leading-7 sm:text-lg">{summary.join(' ')}</p> : null}

      {past ? <PredictionMisses fights={event.fights} lang={lang} /> : null}

      {event.fights.length ? (
        past
          ? <ResultsTable fights={event.fights} eventSlug={slug} />
          : <UpcomingCard key={slug} fights={event.fights} mainEvent={mainEvent} eventSlug={slug} summary={summary.join(' ')} />
      ) : (
        <p className="text-base text-[var(--muted)]">{L(lang, 'As lutas deste card ainda não foram anunciadas.', 'The fights of this card have not been announced yet.', 'Les combats de cette carte n’ont pas encore été annoncés.', 'Las peleas de esta cartelera aún no se han anunciado.')}</p>
      )}

      {!past && event.fights.some((fight) => fight.pick) ? (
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

const HIGH_CONFIDENCE_MISS = 0.7

function PredictionMisses({ fights, lang }: { fights: ResultFight[]; lang: string }) {
  const misses = fights.flatMap((fight) => {
    const { pick, winner } = fight
    if (fight.outcome !== 'win' || !winner || !pick || pick.correct !== false || pick.confidence < HIGH_CONFIDENCE_MISS) return []
    return [{ fight, pick, winner }]
  }).sort((a, b) => b.pick.confidence - a.pick.confidence).slice(0, 3)

  if (!misses.length) return null

  const threshold = formatProbability(HIGH_CONFIDENCE_MISS)
  return (
    <section aria-labelledby="prediction-misses" className="rounded-sm border border-[var(--rule)] bg-[var(--panel)]">
      <header className="px-4 py-3 sm:px-5">
        <h2 id="prediction-misses" className="text-2xl">
          {L(lang, 'Onde o modelo errou', 'Where the model missed', 'Les erreurs du modèle', 'Dónde falló el modelo')}
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {L(lang, `Destaques entre as previsões erradas com ${threshold} de chance ou mais para o favorito.`, `Selected misses where the model gave the favorite at least a ${threshold} chance.`, `Les erreurs marquantes où le favori avait au moins ${threshold} de chances selon le modèle.`, `Errores destacados cuando el modelo dio al favorito al menos un ${threshold} de probabilidad.`)}
        </p>
      </header>
      <ul>
        {misses.map(({ fight, pick, winner }) => {
          const method = fightSummary(fight, lang)
          return (
            <li key={`${fight.fighter_1}-${fight.fighter_2}`} className="border-t border-[var(--rule)] px-4 py-3 sm:px-5">
              <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-[var(--muted)]">{L(lang, 'Previsão registrada', 'Saved prediction', 'Prédiction enregistrée', 'Predicción registrada')}</dt>
                  <dd className="font-semibold">{pick.predicted_winner} · {formatProbability(pick.confidence)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-[var(--muted)]">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</dt>
                  <dd><strong>{winner}</strong>{method ? ` · ${method}` : null}</dd>
                </div>
              </dl>
            </li>
          )
        })}
      </ul>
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

function useEventPage(slug: string) {
  const [state, setState] = useState<{ slug: string | null; event: EventPageData | null; error: string | null }>({ slug: null, event: null, error: null })

  useEffect(() => {
    let ignore = false
    getEventPage(slug)
      .then((event) => {
        if (!ignore) setState({ slug, event, error: null })
      })
      .catch((requestError) => {
        if (ignore) return
        console.error(requestError)
        setState({
          slug,
          event: null,
          error: L(i18n.language, 'Não foi possível carregar o evento da API.', 'Unable to load the event from the API.', 'Impossible de charger l’événement depuis l’API.', 'No se pudo cargar el evento desde la API.'),
        })
      })
    return () => {
      ignore = true
    }
  }, [slug])

  // While another event loads, the one on screen is the previous address: show the loader instead.
  return { event: state.event, error: state.error, loading: state.slug !== slug }
}

function formatDate(date: string | null, lang: string): string {
  if (!date) return L(lang, 'Data a confirmar', 'Date to be confirmed', 'Date à confirmer', 'Fecha por confirmar')
  const parsed = new Date(`${date}T00:00:00`)
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString(localeTag(lang), { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
}
