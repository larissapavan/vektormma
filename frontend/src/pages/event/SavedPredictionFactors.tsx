import { L } from '../../i18n/lang'
import { DataConfidenceNote } from '../../shared/components/DataConfidenceNote'
import { FactorEvidence, FactorSampleCoverage } from '../../shared/components/FactorEvidence'
import { factorSentence } from '../../shared/data/explainMatchup'
import type { ResultPick } from '../../shared/types/api'
import { localizeFeature } from '../../shared/utils/localizeFeature'

export function SavedPredictionFactors({ snapshot, lang }: { snapshot: ResultPick['snapshot']; lang: string }) {
  const names = { a: snapshot?.fighter_a ?? '', b: snapshot?.fighter_b ?? '' }
  const peak = Math.max(0, ...(snapshot?.factors.map(f => Math.abs(f.magnitude)) ?? []))
  return (
    <>
      {snapshot?.factors.length ? (
        <section className="space-y-3 border-t border-[var(--rule)] pt-4">
          <h2 className="text-xl">{L(lang, 'O que pesou na previsão', 'What drove the prediction', 'Les facteurs du pronostic', 'Factores de la predicción')}</h2>
          {peak > 0 && <p className="text-sm text-[var(--muted)]">{L(lang,'As barras comparam o peso de cada fator nesta previsão.','Bars compare the influence of factors in this prediction.','Les barres comparent le poids des facteurs dans ce pronostic.','Las barras comparan el peso de cada factor en esta predicción.')}</p>}
          <ul className="grid gap-3 sm:grid-cols-2">
            {snapshot.factors.map((factor) => (
              <li key={factor.key ?? factor.feature} className="border border-[var(--rule)] p-3">
                <p className="font-bold">{localizeFeature(factor.feature, lang)}</p>
                {peak > 0 && <div aria-hidden="true" className="my-2 h-1.5 bg-[var(--track)]">
                  <div className="h-full bg-[var(--ink)]" style={{ width: Math.abs(factor.magnitude) / peak * 100 + '%' }} />
                </div>}
                <p className="text-sm text-[var(--muted)]">{factorSentence(factor, names, lang)}</p>
                <FactorEvidence factor={factor} names={names} lang={lang} />
              </li>
            ))}
          </ul>
          <FactorSampleCoverage factors={snapshot.factors} names={names} lang={lang} />
        </section>
      ) : (
        <p className="text-sm text-[var(--muted)]">{L(lang, 'Os fatores desta previsão não foram registrados.', 'Factors were not saved for this prediction.', 'Les facteurs de ce pronostic n’ont pas été enregistrés.', 'Los factores de esta predicción no se guardaron.')}</p>
      )}
      <DataConfidenceNote confidence={snapshot?.data_confidence} />
    </>
  )
}
