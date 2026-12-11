import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { matchupSummary } from '../data/explainMatchup'
import type { PredictionResponse, RecentEvaluation } from '../types/api'

/** The prediction in words: what weighs most on each side, and how often picks like this one were right. */
export function MatchupSummary({ prediction, evaluation }: { prediction: PredictionResponse; evaluation: RecentEvaluation | null }) {
  const { i18n } = useTranslation()
  const lines = matchupSummary(prediction, evaluation, i18n.language)
  const [mainReason, ...context] = lines
  const hasWinnerFactor = prediction.main_factors.some((factor) => factor.key && factor.magnitude > 0.002 && factor.impact === prediction.predicted_winner)
  if (!mainReason) return null
  return (
    <div className="border-t border-[var(--rule)] pt-4">
      <h3 className="text-base font-bold">{hasWinnerFactor ? L(i18n.language, 'Principal motivo', 'Main reason', 'Raison principale', 'Motivo principal') : L(i18n.language, 'Contexto da previsão', 'Prediction context', 'Contexte du pronostic', 'Contexto del pronóstico')}</h3>
      <p className="mt-1 max-w-[70ch] text-[15px] leading-6">{mainReason}</p>
      {context.length > 0 ? (
        <details className="mt-2">
          <summary className="w-fit cursor-pointer py-2 text-sm font-semibold underline underline-offset-4">{L(i18n.language, 'Mais contexto', 'More context', 'Plus de contexte', 'Más contexto')}</summary>
          <ul className="mt-1 grid max-w-[70ch] gap-2 text-[15px] leading-6">
            {context.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
