import { L, localeTag } from '../../i18n/lang'
import { factorValues } from '../data/explainMatchup'
import type { MainFactor } from '../types/api'

export function FactorEvidence({ factor, names, lang }: {
  factor: MainFactor
  names: { a: string; b: string }
  lang: string
}) {
  const values = factorValues(factor, lang)
  const counts = [factor.sample_fights_a, factor.sample_fights_b]
  if (!values || (values.every((value) => value == null) && counts.every((count) => count == null))) return null

  return (
    <details className="mt-1 text-sm text-[var(--muted)]">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold underline underline-offset-4">
        {L(lang, 'Dados deste fator', 'Data behind this factor', 'Données de ce facteur', 'Datos de este factor')}
      </summary>
      <dl className="grid grid-cols-2 gap-2">
        {[names.a, names.b].map((name, index) => {
          const formattedCount = counts[index]?.toLocaleString(localeTag(lang))
          return (
            <div key={name} className="min-w-0 border border-[var(--rule)] p-2">
              <dt className="break-words font-bold text-[var(--ink)]">{name}</dt>
              <dd>{values[index] ?? L(lang, 'Dado ausente', 'Data unavailable', 'Donnée manquante', 'Dato no disponible')}</dd>
              {formattedCount != null ? <dd>{L(lang,
                `${formattedCount} lutas com estatísticas no UFC`,
                `${formattedCount} UFC bouts with statistics`,
                `${formattedCount} combats UFC avec statistiques`,
                `${formattedCount} peleas UFC con estadísticas`,
              )}</dd> : null}
            </div>
          )
        })}
      </dl>
    </details>
  )
}
