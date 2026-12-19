import { L, formatDecimal } from '../i18n/lang'
import type { FighterProfile, PredictionResponse } from '../shared/types/api'

export function MatchPlan({ pick, lang }: { pick: PredictionResponse; lang: string }) {
  const gap = Math.round(Math.abs(pick.fighter_a_probability - pick.fighter_b_probability) * 100)
  const a = pick.fighter_a_profile,
    b = pick.fighter_b_profile
  function corner(f: FighterProfile, other: FighterProfile) {
    const routes = [
      [
        f.sig_strikes_landed_per_min,
        other.sig_strikes_landed_per_min,
        L(
          lang,
          'Manter volume em pé',
          'Maintain striking volume',
          'Maintenir le volume debout',
          'Mantener el volumen de pie',
        ),
        L(
          lang,
          'golpes significativos/min',
          'significant strikes/min',
          'frappes significatives/min',
          'golpes significativos/min',
        ),
      ],
      [
        f.takedown_avg_per_15min,
        other.takedown_avg_per_15min,
        L(
          lang,
          'Levar a luta ao chão',
          'Take the fight to the mat',
          'Amener le combat au sol',
          'Llevar la pelea al suelo',
        ),
        L(lang, 'quedas/15 min', 'takedowns/15 min', 'amenées au sol/15 min', 'derribos/15 min'),
      ],
      [
        f.submission_avg_per_15min,
        other.submission_avg_per_15min,
        L(lang, 'Buscar a finalização', 'Hunt for submissions', 'Chercher la soumission', 'Buscar la sumisión'),
        L(lang, 'tentativas/15 min', 'attempts/15 min', 'tentatives/15 min', 'intentos/15 min'),
      ],
      [
        f.reach_cm,
        other.reach_cm,
        L(lang, 'Controlar a distância', 'Control the range', 'Gérer la distance', 'Controlar la distancia'),
        L(lang, 'cm de envergadura', 'cm reach', 'cm d’allonge', 'cm de alcance'),
      ],
    ] as const
    const advantages = routes.filter(([x, y]) => x != null && y != null && x > y).slice(0, 2)
    if (!advantages.length) return null
    return (
      <div key={f.name}>
        <strong>{f.name}</strong>
        {advantages.map(([x, y, title, unit]) => (
          <p className="mt-2 text-sm" key={unit}>
            {title}
            <span className="block text-[var(--muted)]">
              {formatDecimal(x!, 2, lang)} × {formatDecimal(y!, 2, lang)} {unit}
            </span>
          </p>
        ))}
      </div>
    )
  }
  const sides = [corner(a, b), corner(b, a)].filter(Boolean)
  return (
    <aside className="division-desk">
      <h3>{L(lang, 'Cenários de luta', 'Fight scenarios', 'Scénarios du combat', 'Escenarios de pelea')}</h3>
      <p className="text-sm">
        {gap <= 10
          ? L(lang, 'Confronto equilibrado', 'Close matchup', 'Duel serré', 'Duelo parejo')
          : L(
              lang,
              'Diferença entre as probabilidades',
              'Probability gap',
              'Écart de probabilité',
              'Diferencia de probabilidades',
            )}{' '}
        · {gap}{' '}
        {L(lang, 'pontos percentuais', 'percentage points', 'points de pourcentage', 'puntos porcentuales')}
      </p>
      {sides.length > 0 && <div className="grid gap-4 sm:grid-cols-2">{sides}</div>}
      {pick.data_confidence?.level === 'thin' && (
        <p>
          {L(
            lang,
            'Poucos dados disponíveis.',
            'Limited data available.',
            'Données limitées.',
            'Pocos datos disponibles.',
          )}
        </p>
      )}
    </aside>
  )
}
