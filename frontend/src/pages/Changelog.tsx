import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'

export function Changelog() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const t = (...args: [string, string, string, string]) => L(l, ...args)
  const items = [
    [
      '2026-12-20',
      '/track-record',
      'Model Lab',
      t(
        'Compare quatro algoritmos em dois períodos e confira o teste de métodos de vitória.',
        'Compare four algorithms across two periods and review the win-method experiment.',
        'Comparez quatre algorithmes sur deux périodes et consultez le test des méthodes de victoire.',
        'Compara cuatro algoritmos en dos períodos y revisa la prueba de métodos de victoria.',
      ),
    ],
    [
      '2026-12-20',
      '/explore?tab=records',
      'Vektor Scouting',
      t(
        'Filtre sequências de vitórias por organização, categoria e ano.',
        'Filter win streaks by promotion, division and year.',
        'Filtrez les séries de victoires par organisation, catégorie et année.',
        'Filtra las rachas por organización, categoría y año.',
      ),
    ],
    [
      '2026-12-20',
      '/head-to-head',
      t('Simulação no auge', 'Peak simulation', 'Simulation au sommet', 'Simulación en el auge'),
      t(
        'Compare os melhores índices de dois atletas do UFC e monte um card hipotético.',
        'Compare two UFC career peaks and build a hypothetical card.',
        'Comparez deux sommets de carrière UFC et créez une carte hypothétique.',
        'Compara los mejores índices de dos atletas UFC y crea una cartelera hipotética.',
      ),
    ],
    [
      '2026-12-20',
      '/rankings',
      'Vektor Replay',
      t(
        'Consulte posições registradas por data e exporte o ranking atual.',
        'Review positions recorded by date and export current rankings.',
        'Consultez les places par date et exportez le classement actuel.',
        'Consulta las posiciones por fecha y exporta la clasificación actual.',
      ),
    ],
  ]
  return (
    <article className="reading-column space-y-6">
      <h1 className="text-4xl font-bold">{t('Novidades', 'What’s new', 'Nouveautés', 'Novedades')}</h1>
      {items.map(([date, path, title, body]) => (
        <section className="border-t border-[var(--rule)] pt-5" key={path}>
          <time className="text-sm tabular-nums">{date}</time>
          <h2 className="text-2xl font-bold">
            <Link to={path}>{title} →</Link>
          </h2>
          <p>{body}</p>
        </section>
      ))}
    </article>
  )
}
