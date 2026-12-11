import { L } from '../../i18n/lang'
import { DataConfidenceNote } from '../../shared/components/DataConfidenceNote'
import { FactorEvidence, FactorSampleCoverage } from '../../shared/components/FactorEvidence'
import { factorSentence } from '../../shared/data/explainMatchup'
import type { ResultPick } from '../../shared/types/api'
import { localizeFeature } from '../../shared/utils/localizeFeature'

export function SavedPredictionFactors({ snapshot, lang }: { snapshot: ResultPick['snapshot']; lang: string }) {
  const names = { a: snapshot?.fighter_a ?? '', b: snapshot?.fighter_b ?? '' }
  return (
    <>
      {snapshot?.factors.length ? (
        <section className="space-y-3 border-t border-[var(--rule)] pt-4">
          <h2 className="text-xl">{L(lang, 'O que pesou na previsão', 'What drove the prediction', 'Les facteurs du pronostic', 'Factores de la predicción')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {snapshot.factors.map((factor) => (
              <li key={factor.key ?? factor.feature} className="border border-[var(--rule)] p-3">
                <p className="font-bold">{localizeFeature(factor.feature, lang)}</p>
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
