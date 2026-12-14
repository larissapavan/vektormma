import { useState } from 'react'
import { setHideSpoilers, useSpoilers } from '../shared/hooks/useSpoilers'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Check, Eye, EyeOff, X } from 'lucide-react'
import { track } from '@vercel/analytics'

import { L, localeTag } from '../i18n/lang'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { FighterAvatar } from '../shared/components/FighterAvatar'
import { useFighterLookup } from '../shared/hooks/useFighterLookup'
import { EventsTabs } from '../shared/components/EventsTabs'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { sectionActionClass } from '../shared/components/ui/Section'
import { fightPath } from '../seo/athletes'
import { cardSegmentLabel, featuredCardFight, fightsInDisplayOrder, groupByCardSegment, mainEventLabel } from '../shared/data/cardSegments'
import { translateHometown, translateTechnique } from '../shared/data/fightLabels'
import { getDivisionName } from '../shared/data/divisions'
import { eventRecap } from '../shared/data/eventText'
import { formatProbability } from '../shared/data/probability'
import { fightSummary } from '../shared/data/orgFormat'
import { useRecentResults } from '../shared/hooks/useRecentResults'
import type { ResultEvent, ResultFight } from '../shared/types/api'

// The UFC holds about one event a week, so the shortest window is a week. The API takes up to 31 days.
const WINDOWS = [7, 14, 30] as const

function dayLabel(date: string, lang: string) {
  const parsed = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) return date
  const label = parsed.toLocaleDateString(localeTag(lang), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
  return label.charAt(0).toLocaleUpperCase(localeTag(lang)) + label.slice(1)
}

/** The events grouped by day, in the order they came (newest first). */
function byDay(events: ResultEvent[]) {
  const days: { date: string; events: ResultEvent[] }[] = []
  for (const event of events) {
    const last = days[days.length - 1]
    if (last && last.date === event.date) last.events.push(event)
    else days.push({ date: event.date, events: [event] })
  }
  return days
}

export function Results() {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const hideSpoilers = useSpoilers()
  const [days, setDays] = useState<number>(7)
  const { data, loading, error } = useRecentResults(days)

  // The API returns every organization's events; this page is the UFC's, and its numbers count UFC fights only.
  const events = data ? data.events.filter((event) => event.org_id === 'ufc') : []
  const decided = events.reduce((total, event) => total + event.decided, 0)
  const resolved = events.flatMap((event) => event.fights).filter((fight) => fight.pick && fight.pick.correct != null)
  const correct = resolved.filter((fight) => fight.pick?.correct).length
  const accuracy = resolved.length ? correct / resolved.length : null
  const number = (value: number) => value.toLocaleString(localeTag(lang))

  return (
    <div className="space-y-6">
      <EventsTabs upcomingTo="/events" resultsTo="/results" />
      <PageHeader
        title={L(lang, 'Resultados recentes', 'Recent results', 'Résultats récents', 'Resultados recientes')}
        description={L(
          lang,
          'Os eventos mais recentes do UFC, com o resultado oficial ao lado do palpite que o modelo deu antes de cada luta.',
          'The latest UFC events, with the official result next to the pick the model made before each fight.',
          'Les derniers événements de l’UFC, avec le résultat officiel à côté du pronostic fait par le modèle avant chaque combat.',
          'Los eventos más recientes de la UFC, con el resultado oficial junto al pronóstico que dio el modelo antes de cada pelea.',
        )}
        stats={
          data
            ? [
                { label: L(lang, 'eventos', 'events', 'événements', 'eventos'), value: number(events.length) },
                { label: L(lang, 'lutas com resultado', 'fights with a result', 'combats avec résultat', 'peleas con resultado'), value: number(decided) },
                ...(hideSpoilers ? [] : [{
                  label: L(lang, 'acertos do modelo', 'model picks right', 'pronostics justes', 'aciertos del modelo'),
                  value: accuracy == null ? '—' : new Intl.NumberFormat(localeTag(lang), { style: 'percent' }).format(accuracy),
                  note: resolved.length
                    ? L(lang, `${correct} de ${resolved.length}`, `${correct} of ${resolved.length}`, `${correct} sur ${resolved.length}`, `${correct} de ${resolved.length}`)
                    : undefined,
                }]),
              ]
            : undefined
        }
      >
        <div role="group" aria-label={L(lang, 'Período', 'Period', 'Période', 'Período')} className="inline-flex overflow-hidden rounded-sm border-[1.5px] border-[var(--ink)]">
          {WINDOWS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setDays(value)}
              aria-pressed={days === value}
              className={`min-h-11 cursor-pointer px-5 text-[15px] font-bold ${days === value ? 'bg-[var(--ink)] text-[var(--on-ink)]' : 'hover:bg-[var(--panel-hover)]'}`}
            >
              {L(lang, `Últimos ${value} dias`, `Last ${value} days`, `${value} derniers jours`, `Últimos ${value} días`)}
            </button>
          ))}
        </div>
      </PageHeader>

      {error ? <p role="alert" className="error-note">{error}</p> : null}

      {loading && !data ? (
        <LoadingSkeleton className="h-[220px]" />
      ) : data ? (
        <>
          {events.length === 0 ? (
            <p className="bg-[var(--panel)] px-6 py-10 text-base text-[var(--muted)]">
              {L(
                lang,
                'Nenhum evento do UFC com resultado nesse período. Escolha um período maior acima.',
                'No UFC event with results in this period. Choose a longer period above.',
                'Aucun événement de l’UFC avec résultats sur cette période. Choisissez une période plus longue ci-dessus.',
                'Ningún evento de la UFC con resultados en este período. Elige un período más largo arriba.',
              )}
            </p>
          ) : (
            byDay(events).map((day) => (
              <section key={day.date} className="space-y-6">
                <h2 className="section-title"><time dateTime={day.date}>{dayLabel(day.date, lang)}</time></h2>
                {day.events.map((event) => (
                  <EventBlock key={`${event.org_id}-${event.name}-${event.date}`} event={event} />
                ))}
              </section>
            ))
          )}
          <p className="text-[15px] text-[var(--muted)]">
            {L(lang, 'Os palpites são registrados antes de cada card e nunca refeitos depois. ', 'Picks are saved before each card and never redone afterwards. ', 'Les pronostics sont enregistrés avant chaque carte et jamais refaits après. ', 'Los pronósticos se guardan antes de cada cartelera y nunca se rehacen después. ')}
            <Link to="/track-record" className={sectionActionClass}>
              {L(lang, 'Ver o desempenho do modelo', 'See the model’s track record', 'Voir le bilan du modèle', 'Ver el desempeño del modelo')}
            </Link>
          </p>
        </>
      ) : null}
    </div>
  )
}

/** One event: its name, a short written recap, and the fights as rows, official result beside the model's pick. */
function EventBlock({ event }: { event: ResultEvent }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const hideSpoilers = useSpoilers()
  const recap = eventRecap(
    lang,
    event.name,
    event.fights.map((fight) => ({
      a: fight.fighter_1,
      b: fight.fighter_2,
      winner: fight.outcome === 'win' ? fight.winner : null,
      method: fight.method,
      round: fight.round,
      weightClass: fight.weight_class,
      title: fight.title_fight,
      pick: fight.pick ? { winner: fight.pick.predicted_winner, probability: fight.pick.confidence } : null,
    })),
  )
  return (
    <article className="rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-4 sm:p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-3">
        <div className="min-w-0">
          <h3 className="break-words font-display text-[28px] font-extrabold leading-none sm:text-[32px]">
            {event.slug ? (
              <Link to={`/events/${event.slug}`} className="hover:underline hover:decoration-2 hover:underline-offset-4">
                {event.name}
              </Link>
            ) : (
              event.name
            )}
          </h3>
          {event.location ? <p className="mt-1 text-[15px] text-[var(--muted)]">{translateHometown(event.location, lang)}</p> : null}
        </div>
        <p className="text-[15px] text-[var(--muted)]">
          {event.decided === event.total
            ? L(lang, `${event.total} lutas`, `${event.total} fights`, `${event.total} combats`, `${event.total} peleas`)
            : L(lang, `${event.decided} de ${event.total} lutas com resultado`, `${event.decided} of ${event.total} fights decided`, `${event.decided} combats sur ${event.total} terminés`, `${event.decided} de ${event.total} peleas con resultado`)}
        </p>
      </header>
      {!hideSpoilers && recap.length ? <p className="max-w-[70ch] pb-4 text-base leading-7">{recap.join(' ')}</p> : null}
      <ResultsTable fights={event.fights} eventName={event.name} />
    </article>
  )
}

/** The official result beside the saved pick. On an event page, each pair links to its fight analysis. */
export function ResultsTable({ fights, eventSlug, eventName, showSections = false }: {
  fights: ResultFight[]; eventSlug?: string; eventName: string; showSections?: boolean
}) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const names = (fight: ResultFight) => ({ a: fight.fighter_1, b: fight.fighter_2 })
  const featured = featuredCardFight(eventName, fights, names)
  const ordered = fightsInDisplayOrder(eventName, fights, names).filter((fight) => fight !== featured)
  const groups = groupByCardSegment(ordered) ?? [{ segment: undefined, fights: ordered }]
  if (showSections && eventSlug) {
    return <EventFightCards key={eventSlug} featured={featured} groups={groups} eventSlug={eventSlug} />
  }

  return (
    <table className="w-full border-t-[3px] border-[var(--ink)] text-left">
      <thead className="max-md:sr-only">
        <tr className="border-b border-[var(--rule)] text-sm">
          <th className="py-3 pr-4 font-bold">{L(lang, 'Luta', 'Fight', 'Combat', 'Pelea')}</th>
          <th className="py-3 pr-4 font-bold">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</th>
          <th className="py-3 font-bold">{L(lang, 'Palpite do modelo', 'Model’s pick', 'Pronostic du modèle', 'Pronóstico del modelo')}</th>
        </tr>
      </thead>
      {featured ? (
        <tbody className="bg-[var(--panel)]">
          <tr>
            <th colSpan={3} scope="rowgroup" className="scroll-mt-24 py-3 font-display text-xl font-bold max-md:block">{mainEventLabel(lang)}</th>
          </tr>
          <FightRow key={`${featured.fighter_1}-${featured.fighter_2}`} fight={featured} eventSlug={eventSlug} />
        </tbody>
      ) : null}
      {groups.map((group) => (
        <tbody key={group.segment ?? 'all'}>
          {group.segment !== undefined ? (
            <tr>
              <th colSpan={3} scope="rowgroup" className="pb-1 pt-6 font-display text-xl font-extrabold max-md:block">
                {cardSegmentLabel(group.segment, lang)}
              </th>
            </tr>
          ) : null}
          {group.fights.map((fight) => (
            <FightRow key={`${fight.fighter_1}-${fight.fighter_2}`} fight={fight} eventSlug={eventSlug} />
          ))}
        </tbody>
      ))}
    </table>
  )
}

function EventFightCards({ featured, groups, eventSlug }: {
  featured?: ResultFight | null
  groups: { segment?: ResultFight['card_segment']; fights: ResultFight[] }[]
  eventSlug: string
}) {
  const { i18n: { language: lang } } = useTranslation()
  const lookup = useFighterLookup()
  const hideSpoilers = useSpoilers()
  const SpoilerIcon = hideSpoilers ? EyeOff : Eye
  const hasResults = (featured != null && featured.outcome !== 'pending') || groups.some(({ fights }) => fights.some(({ outcome }) => outcome !== 'pending'))
  const sections = groups.filter((group) => group.fights.length).map(({ segment, fights }) => ({
    id: `fight-card-${segment ?? 'other'}`,
    label: segment === undefined
      ? L(lang, 'Demais lutas', 'Other fights', 'Autres combats', 'Otras peleas')
      : cardSegmentLabel(segment, lang),
    fights,
  }))
  const shortcuts = featured ? [{ id: 'fight-card-headliner', label: mainEventLabel(lang) }, ...sections] : sections
  return (
    <>
      {shortcuts.length > 1 || hasResults ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {shortcuts.length > 1 ? (
            <nav aria-label={L(lang, 'Partes do card', 'Card sections', 'Sections de la carte', 'Secciones de la cartelera')} className="flex flex-wrap gap-2">
              {shortcuts.map(({ id, label }) => (
                <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center border border-[var(--rule)] px-3 text-sm font-bold hover:bg-[var(--panel)]">{label}</a>
              ))}
            </nav>
          ) : null}
          {hasResults ? (
            <button type="button" aria-pressed={hideSpoilers} onClick={() => setHideSpoilers(!hideSpoilers)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--rule)] px-3 text-sm font-semibold hover:bg-[var(--panel)] aria-pressed:border-[var(--ink)] aria-pressed:bg-[var(--brand-wash)]">
              <SpoilerIcon className="h-4 w-4" aria-hidden="true" />
              {L(lang, 'Ocultar resultados', 'Hide results', 'Masquer les résultats', 'Ocultar resultados')}
            </button>
          ) : null}
        </div>
      ) : null}
      {featured ? <FeaturedResult fight={featured} eventSlug={eventSlug} /> : null}
      {sections.map(({ id, label, fights }) => (
        <section key={id} id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 space-y-3 pt-2">
          <h3 id={`${id}-heading`} className="border-b border-[var(--rule)] pb-2 font-display text-2xl font-extrabold sm:text-3xl">{label}</h3>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {fights.map((fight) => (
              <BoutResultCard key={`${fight.fighter_1}-${fight.fighter_2}`} fight={fight} eventSlug={eventSlug}
                photos={[lookup(fight.fighter_1)?.image_url ?? null, lookup(fight.fighter_2)?.image_url ?? null]} />
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

function BoutResultCard({ fight, eventSlug, photos }: {
  fight: ResultFight; eventSlug: string; photos: [string | null, string | null]
}) {
  const { i18n: { language: lang } } = useTranslation()
  const hideSpoilers = useSpoilers()
  const [revealed, setRevealed] = useState(false)
  const hidden = hideSpoilers && !revealed && fight.outcome !== 'pending'
  const facts = fightFacts(fight, lang)
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)]">
      <div className="relative grid grid-cols-2">
        {[fight.fighter_1, fight.fighter_2].map((name, index) => {
          const won = !hidden && fight.winner === name
          return (
            <div key={name} className={`flex min-w-0 flex-col gap-1.5 border-t-[3px] px-3 py-3 sm:gap-3 ${index
              ? 'items-end border-[var(--blue-deep)] bg-[color-mix(in_srgb,var(--blue-deep)_8%,var(--panel))] pl-4 text-right sm:flex-row-reverse sm:items-center'
              : 'items-start border-[var(--red-deep)] bg-[color-mix(in_srgb,var(--red-deep)_8%,var(--panel))] pr-4 sm:flex-row sm:items-center'}`}>
              {photos[index] ? <FighterAvatar name={name} imageUrl={photos[index]} className="h-9 w-9 sm:h-11 sm:w-11" /> : null}
              <div className="min-w-0">
                <p className="break-words font-display text-xl font-bold leading-tight">{name}</p>
                {won ? <p className="inline-flex items-center gap-1 text-xs font-bold text-[var(--positive)]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />{L(lang, 'Vitória', 'Winner', 'Victoire', 'Victoria')}
                </p> : null}
              </div>
            </div>
          )
        })}
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[var(--rule)] bg-[var(--panel)] text-[10px] font-bold text-[var(--muted)]">VS</span>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-2 border-y border-[var(--rule)] p-3 text-sm">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-[var(--muted)]">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</p>
          {hidden ? <button type="button" className="min-h-11 text-left font-semibold underline underline-offset-4" onClick={() => setRevealed(true)}>
            {L(lang, 'Revelar resultado', 'Reveal result', 'Révéler le résultat', 'Revelar resultado')}
          </button> : <p className="font-semibold">{resultSummary(fight, lang) || L(lang, 'Sem resultado ainda', 'No result yet', 'Pas encore de résultat', 'Sin resultado todavía')}</p>}
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-[var(--muted)]">{L(lang, 'Palpite do modelo', 'Model’s pick', 'Pronostic du modèle', 'Pronóstico del modelo')}</p>
          {fight.pick ? <Pick pick={hidden ? { ...fight.pick, correct: null } : fight.pick} showLabel={false} /> : <span className="text-[var(--muted)]">{L(lang, 'Sem palpite', 'No pick', 'Pas de pronostic', 'Sin pronóstico')}</span>}
        </div>
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
        {facts ? <p className="text-xs font-semibold text-[var(--muted)]">{facts}</p> : null}
        <ResultAnalysisLink fight={fight} eventSlug={eventSlug} />
      </div>
    </li>
  )
}

function resultSummary(fight: ResultFight, lang: string) {
  const method_detail = fight.method_detail ? translateTechnique(fight.method_detail, lang) : null
  return fightSummary({ ...fight, method_detail }, lang)
}

function fightFacts(fight: ResultFight, lang: string) {
  return [
    fight.bmf_title ? L(lang, 'Cinturão BMF', 'BMF title', 'Titre BMF', 'Cinturón BMF')
      : fight.title_fight ? L(lang, 'Luta pelo cinturão', 'Title fight', 'Combat pour le titre', 'Pelea por el título') : null,
    fight.weight_class ? getDivisionName(fight.weight_class, lang) : null,
  ].filter(Boolean).join(' · ')
}

function ResultAnalysisLink({ fight, eventSlug, featured = false }: { fight: ResultFight; eventSlug: string; featured?: boolean }) {
  const { i18n: { language: lang } } = useTranslation()
  return (
    <Link
      to={fightPath(fight.fighter_1, fight.fighter_2, eventSlug)}
      onClick={() => { if (import.meta.env.PROD) track('UFC fight analysis opened', { event: eventSlug }) }}
      className={featured
        ? 'inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--rule)] bg-[var(--panel)] px-3 text-sm font-semibold hover:bg-[var(--brand-wash)]'
        : 'text-sm font-semibold underline decoration-[var(--rule)] underline-offset-4 hover:decoration-current'}
    >
      {fight.outcome === 'pending'
        ? L(lang, 'Ver a análise da luta', 'See the fight analysis', 'Voir l’analyse du combat', 'Ver el análisis de la pelea')
        : L(lang, 'Ver previsão pré-luta', 'See the pre-fight prediction', 'Voir le pronostic d’avant-combat', 'Ver la predicción previa')}
      {featured ? <ArrowUpRight className="h-4 w-4" aria-hidden="true" /> : null}
    </Link>
  )
}

function FeaturedResult({ fight, eventSlug }: { fight: ResultFight; eventSlug: string }) {
  const { i18n: { language: lang } } = useTranslation()
  const lookup = useFighterLookup()
  const hideSpoilers = useSpoilers()
  const [revealed, setRevealed] = useState(false)
  const hidden = hideSpoilers && !revealed && fight.outcome !== 'pending'
  const facts = fightFacts(fight, lang)

  return (
    <section id="fight-card-headliner" aria-labelledby="headliner-heading" className="scroll-mt-24 overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)]">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
        <h3 id="headliner-heading" className="font-display text-2xl font-extrabold">{mainEventLabel(lang)}</h3>
        {facts ? <p className="text-sm font-semibold text-[var(--muted)]">{facts}</p> : null}
      </header>
      <div className="relative grid grid-cols-2 border-y border-[var(--rule)]">
        {[fight.fighter_1, fight.fighter_2].map((name, index) => {
          const won = !hidden && fight.winner === name
          return (
            <div key={name} className={`min-w-0 border-t-4 px-3 py-4 sm:px-6 sm:py-6 ${index
              ? 'border-[var(--blue-deep)] bg-[color-mix(in_srgb,var(--blue-deep)_10%,var(--panel))] text-right'
              : 'border-[var(--red-deep)] bg-[color-mix(in_srgb,var(--red-deep)_10%,var(--panel))]'}`}>
              <div className={`flex h-full min-w-0 flex-col gap-3 sm:items-center sm:gap-5 ${index
                ? 'items-end sm:flex-row-reverse' : 'items-start sm:flex-row'}`}>
                <FighterAvatar name={name} imageUrl={lookup(name)?.image_url ?? null} className="h-16 w-16 sm:h-24 sm:w-24 lg:h-28 lg:w-28" />
                <div className="min-w-0">
                  <p className="break-words font-display text-2xl font-extrabold leading-tight sm:text-4xl">{name}</p>
                  {won ? (
                    <span className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-[var(--positive)]">
                      <Check className="h-4 w-4" aria-hidden="true" />{L(lang, 'Vitória', 'Winner', 'Victoire', 'Victoria')}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          )
        })}
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-[var(--rule)] bg-[var(--panel)] text-xs font-bold text-[var(--muted)]">VS</span>
      </div>
      <footer className="grid items-center gap-3 bg-[var(--mat)] px-4 py-4 sm:px-6 md:grid-cols-[1fr_1fr_auto]">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--muted)]">{L(lang, 'Resultado oficial', 'Official result', 'Résultat officiel', 'Resultado oficial')}</p>
          {hidden ? (
            <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setRevealed(true)}>
              {L(lang, 'Revelar resultado', 'Reveal result', 'Révéler le résultat', 'Revelar resultado')}
            </button>
          ) : <p className="mt-1 font-bold">{resultSummary(fight, lang) || L(lang, 'Sem resultado ainda', 'No result yet', 'Pas encore de résultat', 'Sin resultado todavía')}</p>}
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-[var(--muted)]">{L(lang, 'Palpite do modelo', 'Model’s pick', 'Pronostic du modèle', 'Pronóstico del modelo')}</p>
          {fight.pick ? <Pick pick={hidden ? { ...fight.pick, correct: null } : fight.pick} showLabel={false} /> : <span className="text-sm text-[var(--muted)]">{L(lang, 'Sem palpite', 'No pick', 'Pas de pronostic', 'Sin pronóstico')}</span>}
        </div>
        <div><ResultAnalysisLink fight={fight} eventSlug={eventSlug} featured /></div>
      </footer>
    </section>
  )
}

function FightRow({ fight, eventSlug }: { fight: ResultFight; eventSlug?: string }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const hideSpoilers = useSpoilers()
  const [revealed, setRevealed] = useState(false)
  const hidden = hideSpoilers && !revealed && fight.outcome !== 'pending'
  const name = (value: string) => (!hidden && fight.winner === value ? <strong className="font-bold">{value}</strong> : <span className="text-[var(--muted)]">{value}</span>)
  const facts = fightFacts(fight, lang)

  return (
    <tr className="border-b border-[var(--rule)] align-top max-md:grid max-md:gap-1 max-md:py-3.5">
      <td className="py-3.5 pr-4 max-md:py-0">
        <p className="text-base">
          {name(fight.fighter_1)} <span className="text-[var(--muted)]">vs</span> {name(fight.fighter_2)}
        </p>
        {eventSlug ? <ResultAnalysisLink fight={fight} eventSlug={eventSlug} /> : null}
        {facts ? <p className="text-[15px] text-[var(--muted)]">{facts}</p> : null}
      </td>
      <td className="py-3.5 pr-4 text-base max-md:py-0">
        {hidden ? <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setRevealed(true)}>
          {L(lang, 'Revelar resultado', 'Reveal result', 'Révéler le résultat', 'Revelar resultado')}
        </button> : fight.outcome === 'pending' ? <span className="text-[var(--muted)]">{L(lang, 'Sem resultado ainda', 'No result yet', 'Pas encore de résultat', 'Sin resultado todavía')}</span> : resultSummary(fight, lang)}
      </td>
      <td className="py-3.5 text-base max-md:py-0">{fight.pick ? <Pick pick={hidden ? { ...fight.pick, correct: null } : fight.pick} /> : <span className="text-[var(--muted)]">{L(lang, 'Sem palpite', 'No pick', 'Pas de pronostic', 'Sin pronóstico')}</span>}</td>
    </tr>
  )
}

/** The model's pick, its estimated chance and whether it was right: an icon and a word, never a colour alone. */
function Pick({ pick, showLabel = true }: { pick: NonNullable<ResultFight['pick']>; showLabel?: boolean }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <span className="max-md:font-semibold">
        {showLabel ? <span className="md:sr-only">{L(lang, 'Palpite: ', 'Pick: ', 'Pronostic : ', 'Pronóstico: ')}</span> : null}
        {pick.predicted_winner} ({formatProbability(pick.confidence)})
      </span>
      {pick.correct == null ? null : pick.correct ? (
        <span className="inline-flex items-center gap-1 font-bold text-[var(--positive)]">
          <Check className="h-4 w-4" aria-hidden="true" />
          {L(lang, 'acertou', 'right', 'juste', 'acertó')}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 font-bold">
          <X className="h-4 w-4" aria-hidden="true" />
          {L(lang, 'errou', 'wrong', 'raté', 'falló')}
        </span>
      )}
    </span>
  )
}
