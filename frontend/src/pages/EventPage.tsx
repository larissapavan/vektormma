import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, ClipboardPen, MapPin, Swords } from 'lucide-react'

import i18n from '../i18n'
import { L, localeTag } from '../i18n/lang'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { eventPreview, eventRecap } from '../shared/data/eventText'
import { translateHometown } from '../shared/data/fightLabels'
import { getEventPage } from '../shared/services/api'
import type { EventLink, EventPage as EventPageData } from '../shared/types/api'
import { NotFound } from './NotFound'
import { ResultsTable } from './Results'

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

  return (
    <article className="space-y-8">
      <Link to={past ? '/results' : '/events'} className="inline-flex min-h-11 items-center gap-2 text-[17px] font-semibold text-[var(--muted)] hover:text-[var(--ink)]">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {past ? L(lang, 'Resultados', 'Results', 'Résultats', 'Resultados') : L(lang, 'Eventos', 'Events', 'Événements', 'Eventos')}
      </Link>

      <header className="border-b-[3px] border-[var(--ink)] pb-5">
        <p className="text-[15px] font-bold uppercase tracking-wide text-[var(--muted)]">
          {past ? L(lang, 'Card encerrado', 'Card completed', 'Carte terminée', 'Cartelera finalizada') : L(lang, 'Card anunciado', 'Announced card', 'Carte annoncée', 'Cartelera anunciada')}
        </p>
        <h1 className="mt-1 font-display text-[40px] font-black leading-none sm:text-[56px]">{event.name}</h1>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-base text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
            {formatDate(event.date, lang)}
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

      {summary.length ? <p className="max-w-[70ch] text-base leading-7 sm:text-lg">{summary.join(' ')}</p> : null}

      {!past && event.date && event.fights.length ? (
        <Link to={`/my-card?card=${event.date}`} className="ghost-action inline-flex items-center gap-2 px-4">
          <ClipboardPen className="h-4 w-4" aria-hidden="true" />
          {L(lang, 'Dar seus palpites para o card', 'Make your picks for the card', 'Faire vos pronostics sur la carte', 'Haz tus pronósticos de la cartelera')}
        </Link>
      ) : null}

      {event.fights.length ? (
        <ResultsTable fights={event.fights} linkFights />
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
