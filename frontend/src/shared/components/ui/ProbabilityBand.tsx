import { useTranslation } from 'react-i18next'

import { L } from '../../../i18n/lang'
import { formatProbability, formatProbabilityPair } from '../../data/probability'

/**
 * The model's estimate under a corner split: a band from edge to edge, red then blue, split exactly where the probability
 * falls, with both percentages in the display face. The numbers sit above a thinner band.
 */
export function ProbabilityBand({
  nameA,
  nameB,
  probabilityA,
}: {
  /** The red corner. */
  nameA: string
  /** The blue corner. */
  nameB: string
  probabilityA: number
}) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const probabilityB = 1 - probabilityA
  const [labelA, labelB] = formatProbabilityPair(probabilityA, probabilityB)
  const pctA = labelA.replace('%', '')
  const pctB = labelB.replace('%', '')
  // The band splits at the probability itself, not at the rounded label.
  const split = `${Math.min(100, Math.max(0, probabilityA * 100))}%`

  return (
    <div
      role="img"
      aria-label={L(
        lang,
        `Chance de vitória estimada pelo modelo: ${nameA} ${pctA} por cento, ${nameB} ${pctB} por cento`,
        `Win chance estimated by the model: ${nameA} ${pctA} percent, ${nameB} ${pctB} percent`,
        `Chance de victoire estimée par le modèle : ${nameA} ${pctA} pour cent, ${nameB} ${pctB} pour cent`,
        `Probabilidad de victoria estimada por el modelo: ${nameA} ${pctA} por ciento, ${nameB} ${pctB} por ciento`,
      )}
    >
      <div className="chance-scale" aria-hidden="true">
        <b>{labelA}</b>
        <span>{L(lang, 'Chance de vitória', 'Win probability', 'Probabilité de victoire', 'Probabilidad de victoria')}</span>
        <b>{labelB}</b>
        <div className="chance-line"><i style={{ width: split }} /></div>
      </div>
    </div>
  )
}

/** "The model gives X a NN% chance of winning.", the one way the site words a prediction. */
export function predictionSentence(lang: string, winner: string, probability: number) {
  const chance = formatProbability(probability)
  return L(
    lang,
    `O modelo dá ${chance} de chance de vitória a ${winner}.`,
    `The model gives ${winner} a ${chance} chance of winning.`,
    `Le modèle donne à ${winner} ${chance} de chances de gagner.`,
    `El modelo da a ${winner} un ${chance} de probabilidad de ganar.`,
  )
}
