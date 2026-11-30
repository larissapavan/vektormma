import { L } from '../../i18n/lang'

/** The part of a card a bout is on, as the API sends it (from the start time ESPN gives each bout). */
export type CardSegment = 'main' | 'prelims' | 'early_prelims'

const ORDER: (CardSegment | null)[] = ['main', 'prelims', 'early_prelims', null]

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
 * The fights of a card split into main card, prelims and early prelims, in that order, each keeping the order of the card.
 * Bouts the source gives no part go last, as "other fights". Null when no bout has a part (older cards): the card is one list.
 */
export function groupByCardSegment<T extends { card_segment?: string | null }>(fights: T[]): CardGroup<T>[] | null {
  const known = (value: string | null | undefined): CardSegment | null => (value === 'main' || value === 'prelims' || value === 'early_prelims' ? value : null)
  if (!fights.some((fight) => known(fight.card_segment))) return null
  return ORDER.map((segment) => ({ segment, fights: fights.filter((fight) => known(fight.card_segment) === segment) })).filter((group) => group.fights.length > 0)
}
