import { L } from '../../i18n/lang'
const weights: Record<string, number> = {
  strawweight: 115,
  flyweight: 125,
  bantamweight: 135,
  featherweight: 145,
  lightweight: 155,
  welterweight: 170,
  middleweight: 185,
  'light heavyweight': 205,
  heavyweight: 265,
}
export function DivisionMark({ division, lang }: { division: string | null; lang: string }) {
  const weight = weights[(division ?? '').toLowerCase().replace(/^women.s /, '')]
  if (!weight) return null
  return (
    <svg
      width="42"
      height="46"
      viewBox="0 0 44 48"
      className="float-left mr-3"
      role="img"
      aria-label={
        L(lang, 'Limite da categoria', 'Division limit', 'Limite de catégorie', 'Límite de categoría') +
        ' ' +
        weight +
        ' lb'
      }
    >
      <path d="M2 5L22 1 42 5V32L22 46 2 32Z" fill="var(--panel-hover)" stroke="var(--border-mid)" />
      <path d="M8 9L22 6 36 9M15 36L22 41 29 36" fill="none" stroke="var(--brand-action)" strokeWidth="2" />
      <text
        x="22"
        y="30"
        fill="var(--ink)"
        textAnchor="middle"
        fontFamily="var(--font-display)"
        fontSize="20"
        fontWeight="900"
      >
        {weight}
      </text>
    </svg>
  )
}
