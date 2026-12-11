import { L, localeTag } from '../../i18n/lang'
import { factorValues } from '../data/explainMatchup'
import type { MainFactor } from '../types/api'
import { localizeFeature } from '../utils/localizeFeature'

export function FactorEvidence({ factor, names, lang }: {
  factor: MainFactor
  names: { a: string; b: string }
  lang: string
}) {
  const sentenceShowsValues = factor.value_a != null && factor.value_b != null &&
    factor.value_a !== factor.value_b && !(factor.results_a && factor.results_b)
  const values = sentenceShowsValues ? null : factorValues(factor, lang)
  if (!values?.some((value) => value != null)) return null

  return (
    <details className="mt-1 text-sm text-[var(--muted)]">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold underline underline-offset-4">
        {L(lang, 'Dados deste fator', 'Data behind this factor', 'Données de ce facteur', 'Datos de este factor')}
      </summary>
      <dl className="grid grid-cols-2 gap-2">
        {[names.a, names.b].map((name, index) => values[index] == null ? null : (
          <div key={name} className="min-w-0 border border-[var(--rule)] p-2">
            <dt className="break-words font-bold text-[var(--ink)]">{name}</dt>
            <dd>{values[index]}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

export function FactorSampleCoverage({ factors, names, lang }: {
  factors: MainFactor[]
  names: { a: string; b: string }
  lang: string
}) {
  const groups = new Map<string, { counts: [number | null, number | null]; features: string[] }>()
  for (const factor of factors) {
    const counts: [number | null, number | null] = [factor.sample_fights_a ?? null, factor.sample_fights_b ?? null]
    if (counts.every((count) => count == null)) continue
    const key = counts.join(':')
    const feature = localizeFeature(factor.feature, lang)
    const group = groups.get(key)
    if (group) group.features.push(feature)
    else groups.set(key, { counts, features: [feature] })
  }
  if (!groups.size) return null

  return (
    <details className="border-t border-[var(--rule)] text-sm text-[var(--muted)]">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold underline underline-offset-4">
        {L(lang, 'Lutas com estatísticas no UFC', 'UFC bouts with statistics', 'Combats UFC avec statistiques', 'Peleas UFC con estadísticas')}
      </summary>
      {[...groups].map(([key, { counts, features }]) => (
        <div key={key} className="pb-3">
          <p>{new Intl.ListFormat(localeTag(lang)).format(features)}</p>
          <dl className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
            {[names.a, names.b].map((name, index) => {
              const count = counts[index]
              return count == null ? null : (
                <div key={name} className="flex gap-2">
                  <dt className="font-semibold text-[var(--ink)]">{name}</dt>
                  <dd className="tabular-nums">{count.toLocaleString(localeTag(lang))}</dd>
                </div>
              )
            })}
          </dl>
        </div>
      ))}
    </details>
  )
}
