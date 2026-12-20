import { cardAnalysis } from '../shared/data/eventText'
/**
 * The UFC event pages (/events/ufc-334-gane-vs-hokit) as plain text: title, description, body and structured data in every
 * language. events.json (a small index) and eventDetails.json (the fights, read by the build only) are written by
 * scripts/build_seo_pages.py. The build turns them into one HTML file per event (seoPages in vite.config.ts), and the app
 * uses eventText for the tab title once it runs. No React here: the build imports this file too.
 */

import { L, langPath, type UiLang } from '../i18n/lang'
import { cardSegmentLabel, featuredCardFight, fightsInDisplayOrder, groupByCardSegment, mainEventLabel } from '../shared/data/cardSegments'
import { getDivisionName } from '../shared/data/divisions'
import { getMethodLabel, translateHometown } from '../shared/data/fightLabels'
import { formatProbability } from '../shared/data/probability'
import { athleteSlug, eventDay, fightPath } from './athletes'
import { absoluteUrl, type BodyItem, type BodyPage, type RouteText } from './htmlMeta'
import type { JsonLd, Trail } from './structuredData'

export interface EventSeo {
  slug: string
  name: string
  date: string | null
  location: string | null
  status: 'upcoming' | 'in_progress' | 'past'
  fights: number
  /** The two corners of the main event. */
  main: [string, string] | null
  /** [right, settled] of the picks saved before the card, once any is settled. */
  picks: [number, number] | null
}

export interface EventFightSeo {
  a: string
  b: string
  winner: string | null
  method: string | null
  round: number | null
  time: string | null
  weightClass: string | null
  title: boolean
  pick: { winner: string; probability: number; correct: boolean | null } | null
  /** Main card, prelims or early prelims; absent on older cards. */
  segment?: 'main' | 'prelims' | 'early_prelims' | null
}

export function eventPath(slug: string): string {
  return `/events/${slug}`
}

function day(event: EventSeo, lang: string): string {
  return event.date ? eventDay(event.date, lang) : L(lang, 'data a confirmar', 'date to be confirmed', 'date à confirmer', 'fecha por confirmar')
}

export function eventText(lang: string, event: EventSeo): RouteText {
  const where = event.location ? `, ${translateHometown(event.location, lang)}` : ''
  const when = `${day(event, lang)}${where}.`
  const main = event.main ? L(lang, ` Luta principal: ${event.main[0]} vs. ${event.main[1]}.`, ` Main event: ${event.main[0]} vs. ${event.main[1]}.`, ` Combat principal : ${event.main[0]} vs ${event.main[1]}.`, ` Pelea estelar: ${event.main[0]} vs. ${event.main[1]}.`) : ''
  const record = event.picks
    ? L(lang, ` O modelo acertou ${event.picks[0]} de ${event.picks[1]} palpites.`, ` The model got ${event.picks[0]} of ${event.picks[1]} picks right.`, ` Le modèle a eu raison sur ${event.picks[0]} des ${event.picks[1]} pronostics.`, ` El modelo acertó ${event.picks[0]} de ${event.picks[1]} pronósticos.`)
    : ''
  const lead =
    event.status !== 'upcoming'
      ? L(lang, `Resultados do ${event.name}, ${when}`, `${event.name} results, ${when}`, `Résultats de ${event.name}, ${when}`, `Resultados de ${event.name}, ${when}`)
      : L(lang, `Card do ${event.name}, ${when}`, `${event.name} fight card, ${when}`, `Carte de ${event.name}, ${when}`, `Cartelera de ${event.name}, ${when}`)
  const tail =
    event.status === 'in_progress'
      ? L(lang, ' Resultados parciais à medida que são publicados.', ' Partial results as they are published.', ' Résultats partiels au fil de leur publication.', ' Resultados parciales a medida que se publican.')
      : event.status === 'past'
      ? L(lang, ' Resultado oficial de cada luta ao lado do palpite do modelo.', ' The official result of every fight next to the model’s pick.', ' Le résultat officiel de chaque combat à côté du pronostic du modèle.', ' El resultado oficial de cada pelea junto al pronóstico del modelo.')
      : L(lang, ' Todas as lutas com a chance de cada lutador segundo o modelo.', ' Every fight with each fighter’s chance according to the model.', ' Tous les combats avec la chance de chaque combattant selon le modèle.', ' Todas las peleas con la probabilidad de cada peleador según el modelo.')
  return { title: event.name, description: `${lead}${main}${record}${tail}` }
}

function fightLine(lang: UiLang, fight: EventFightSeo, athleteSlugs: Set<string>): BodyItem {
  const name = (value: string) => (athleteSlugs.has(athleteSlug(value)) ? { label: value, href: langPath(lang, `/athlete/${athleteSlug(value)}`) } : value)
  const division = [fight.title ? L(lang, 'luta pelo cinturão', 'title fight', 'combat pour le titre', 'pelea por el título') : null, fight.weightClass ? getDivisionName(fight.weightClass, lang) : null].filter(Boolean).join(', ')
  const result = fight.winner
    ? L(lang, ` Vitória de ${fight.winner}`, ` ${fight.winner} won`, ` Victoire de ${fight.winner}`, ` Ganó ${fight.winner}`) +
      [fight.method ? getMethodLabel(fight.method, lang) : null, fight.round ? `R${fight.round}` : null, fight.time].filter(Boolean).map((part) => `, ${part}`).join('') +
      '.'
    : ''
  const pick = fight.pick
    ? ` ${L(lang, 'Palpite do modelo', 'Model’s pick', 'Pronostic du modèle', 'Pronóstico del modelo')}: ${fight.pick.winner} (${formatProbability(fight.pick.probability)})${
        fight.pick.correct == null ? '' : fight.pick.correct ? L(lang, ', acertou', ', right', ', juste', ', acertó') : L(lang, ', errou', ', wrong', ', raté', ', falló')
      }.`
    : ''
  return [name(fight.a), ' vs. ', name(fight.b), `${division ? ` (${division})` : ''}.${result}${pick}`]
}

export function eventBody(lang: UiLang, event: EventSeo, fights: EventFightSeo[], athleteSlugs: Set<string>, neighbours: { previous?: EventSeo; next?: EventSeo }): BodyPage {
  const text = eventText(lang, event)
  const links = [neighbours.previous, neighbours.next]
    .filter((other): other is EventSeo => Boolean(other))
    .map((other) => ({ label: other.name, href: langPath(lang, eventPath(other.slug)) }))
  const upcoming = event.status === 'upcoming'
  const analysis = event.status === 'in_progress' ? null : cardAnalysis(lang, fights, event.status)
  const segmented = fights.map((fight) => ({ ...fight, card_segment: fight.segment }))
  const featured = featuredCardFight(event.name, segmented, (fight) => fight, upcoming)
  const ordered = fightsInDisplayOrder(event.name, segmented, (fight) => fight, upcoming).filter((fight) => fight !== featured)
  const groups = groupByCardSegment(ordered)
  const displayed = groups?.flatMap((group) => group.fights) ?? ordered
  const fightLinks = featured ? [featured, ...displayed] : displayed
  return {
    title: event.name,
    intro: text.description,
    sections: [
      ...(analysis ? [analysis] : []),
      ...(featured ? [{ heading: mainEventLabel(lang), bullets: [fightLine(lang, featured, athleteSlugs)] }] : []),
      ...(groups?.map((group) => ({
        heading: cardSegmentLabel(group.segment, lang),
        bullets: group.fights.map((fight) => fightLine(lang, fight, athleteSlugs)),
      })) ??
        (ordered.length ? [{ heading: upcoming ? L(lang, 'Lutas do card', 'Fights on the card', 'Combats de la carte', 'Peleas de la cartelera') : L(lang, 'Resultados', 'Results', 'Résultats', 'Resultados'), bullets: ordered.map((fight) => fightLine(lang, fight, athleteSlugs)) }] : [])),
      ...(fights.length
        ? [{ heading: L(lang, 'Ficha de cada luta', 'Record for each fight', 'Fiche de chaque combat', 'Ficha de cada pelea'), links: fightLinks.map((fight) => ({ label: `${fight.a} vs. ${fight.b}`, href: langPath(lang, fightPath(fight.a, fight.b, event.slug)) })) }]
        : []),
      ...(links.length ? [{ heading: L(lang, 'Outros eventos', 'Other events', 'Autres événements', 'Otros eventos'), links }] : []),
    ],
  }
}

/** The event (a SportsEvent with its bouts) and the breadcrumb Home > Events > event. */
export function eventJsonLd(siteUrl: string, lang: UiLang, event: EventSeo, fights: EventFightSeo[], trail: Trail): JsonLd[] {
  const path = eventPath(event.slug)
  const url = absoluteUrl(siteUrl, langPath(lang, path))
  const main: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SportsEvent',
    name: event.name,
    url,
    mainEntityOfPage: url,
    inLanguage: L(lang, 'pt-BR', 'en-US', 'fr-FR', 'es-419'),
    sport: L(lang, 'Artes marciais mistas', 'Mixed martial arts', 'Arts martiaux mixtes', 'Artes marciales mixtas'),
    ...(event.date ? { startDate: event.date } : {}),
    eventStatus: 'https://schema.org/EventScheduled',
    description: eventText(lang, event).description,
    ...(event.location ? { location: { '@type': 'Place', name: event.location, address: event.location } } : {}),
    organizer: { '@type': 'SportsOrganization', name: 'UFC' },
    subEvent: fights.map((fight) => ({ '@type': 'SportsEvent', name: `${fight.a} vs. ${fight.b}`, ...(event.date ? { startDate: event.date } : {}) })),
  }
  const steps = [
    { name: trail.site, path: '/' },
    { name: trail.list, path: trail.listPath },
    { name: event.name, path },
  ]
  const breadcrumb: JsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: steps.map((step, index) => ({ '@type': 'ListItem', position: index + 1, name: step.name, item: absoluteUrl(siteUrl, langPath(lang, step.path)) })),
  }
  return [main, breadcrumb]
}
