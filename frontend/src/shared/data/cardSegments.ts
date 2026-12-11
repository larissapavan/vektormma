import { L } from '../../i18n/lang'
import { headliner } from './eventText'

/** The part of a card a bout is on, as the API sends it (from the start time ESPN gives each bout). */
export type CardSegment = 'main' | 'prelims' | 'early_prelims'

const CHRONOLOGICAL_ORDER: CardSegment[] = ['early_prelims', 'prelims', 'main']
const DISPLAY_ORDER: (CardSegment | null)[] = ['main', 'prelims', 'early_prelims', null]

export function cardSegmentLabel(segment: CardSegment | null, language: string): string {
  if (segment === 'main') return L(language, 'Card principal', 'Main card', 'Carte principale', 'Cartelera principal')
  if (segment === 'prelims') return L(language, 'Card preliminar', 'Prelims', 'Carte préliminaire', 'Cartelera preliminar')
  if (segment === 'early_prelims') return L(language, 'Preliminares iniciais', 'Early prelims', 'Préliminaires d’ouverture', 'Preliminares iniciales')
  return L(language, 'Outras lutas', 'Other fights', 'Autres combats', 'Otras peleas')
}

export interface CardGroup<T> {
  segment: CardSegment | null
  fights: T[]
}

/**
 * Shows the main card before prelims, preserving the sequence within each group.
 * Unclassified bouts stay separate. Null when no bout has a segment (older cards).
 */
export function groupByCardSegment<T extends { card_segment?: string | null }>(fights: T[]): CardGroup<T>[] | null {
  const known = (value: string | null | undefined): CardSegment | null => (value === 'main' || value === 'prelims' || value === 'early_prelims' ? value : null)
  if (!fights.some((fight) => known(fight.card_segment))) return null
  return DISPLAY_ORDER.map((segment) => ({ segment, fights: fights.filter((fight) => known(fight.card_segment) === segment) })).filter((group) => group.fights.length > 0)
}

export function featuredCardFight<T>(
  eventName: string,
  fights: T[],
  names: (fight: T) => { a: string; b: string },
  firstIsMain = false,
): T | undefined {
  return headliner(eventName, fights.map((fight) => ({ ...names(fight), fight })), firstIsMain)?.fight
}

export function mainEventLabel(language: string): string {
  return L(language, 'Luta principal', 'Main event', 'Combat principal', 'Pelea estelar')
}

/** UFC schedules arrive headliner-first. For other cards use the named headliner or the first and last known segments. */
export function fightsInChronologicalOrder<T extends { card_segment?: string | null }>(
  eventName: string,
  fights: T[],
  names: (fight: T) => { a: string; b: string },
  firstIsMain = false,
): T[] {
  if (fights.length < 2) return fights
  if (firstIsMain) return [...fights].reverse()

  const named = headliner(eventName, fights.map((fight, index) => ({ ...names(fight), index })), false)
  if (named?.index === 0) return [...fights].reverse()
  if (named?.index === fights.length - 1) return fights

  const segments = fights
    .map((fight) => fight.card_segment == null ? -1 : CHRONOLOGICAL_ORDER.indexOf(fight.card_segment as CardSegment))
    .filter((segment) => segment >= 0)
  return segments.length > 1 && segments[0] > segments[segments.length - 1] ? [...fights].reverse() : fights
}

/** Lists the latest bout first, as on ESPN's Fightcenter. */
export function fightsInDisplayOrder<T extends { card_segment?: string | null }>(
  eventName: string,
  fights: T[],
  names: (fight: T) => { a: string; b: string },
  firstIsMain = false,
): T[] {
  if (firstIsMain) return fights
  return [...fightsInChronologicalOrder(eventName, fights, names)].reverse()
}
