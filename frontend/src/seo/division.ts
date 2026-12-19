import { L } from '../i18n/lang'
import { getDivisionName } from '../shared/data/divisions'

export const classes = [
  'Flyweight',
  'Bantamweight',
  'Featherweight',
  'Lightweight',
  'Welterweight',
  'Middleweight',
  'Light Heavyweight',
  'Heavyweight',
  "Women's Strawweight",
  "Women's Flyweight",
  "Women's Bantamweight",
]
export function divisionPath(category: string) {
  return '/rankings/' + category.toLowerCase().replace(/'/g, '').replaceAll(' ', '-')
}
export function divisionText(lang: string, category: string) {
  const name = getDivisionName(category, lang)
  return {
    title: L(lang, 'Ranking UFC', 'UFC rankings', 'Classement UFC', 'Ranking UFC') + ' · ' + name,
    description: L(
      lang,
      `UFC · ${name}. Cinturão, 15 primeiros colocados e evolução das posições.`,
      `UFC · ${name}. Champion, top 15 contenders and ranking history.`,
      `UFC · ${name}. Ceinture, top 15 et évolution du classement.`,
      `UFC · ${name}. Cinturón, los 15 primeros y evolución del ranking.`,
    ),
  }
}
