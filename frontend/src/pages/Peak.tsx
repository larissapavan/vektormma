import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { L } from '../i18n/lang'
import { ShareSheet } from '../shared/components/ShareSheet'

const key = 'vektor:simulations:1'
function saved(): string[] {
  try {
    const xs = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(xs) ? xs.filter((x) => typeof x === 'string').slice(0, 15) : []
  } catch {
    return []
  }
}
export function Peak({ names, rows }: { names: string[]; rows: { day: string; score: number }[][] }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [card, set] = useState(saved)
  const [failed, fail] = useState(false)
  function change(next: string[]) {
    set(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      fail(false)
    } catch {
      fail(true)
    }
  }
  if (names[0] === names[1]) return null
  const peaks = rows.map((xs) => xs.reduce((best, r) => (r.score > best.score ? r : best)))
  const a = Math.round(100 / (1 + 10 ** ((peaks[1].score - peaks[0].score) / 400)))
  const line = names[0] + ' ' + a + '% × ' + (100 - a) + '% ' + names[1]
  return (
    <details className="arena analysis-desk">
      <summary>
        {L(l, 'Simular confronto no auge', 'Simulate peak matchup', 'Simuler au sommet', 'Simular en el auge')}
      </summary>
      {peaks.map((r, i) => (
        <div key={i} className="insight-row">
          <span>
            <b>{names[i]}</b>
            <small>
              {r.day} · {r.score} pts
            </small>
          </span>
          <strong>{i ? 100 - a : a}%</strong>
        </div>
      ))}
      <p>
        {L(
          l,
          'Cenário hipotético pela fórmula Elo (escala 400) aplicada ao maior índice Vektor após uma luta no UFC. Não ajusta peso ou época e não é uma previsão calibrada.',
          'Hypothetical Elo formula (400 scale) using peak post-fight UFC Vektor scores. No era or weight adjustment. Uncalibrated.',
          'Simulation Elo (échelle 400) sur les meilleurs scores Vektor après combat UFC. Sans correction de poids ou d’époque. Non calibrée.',
          'Simulación Elo (escala 400) con máximos Vektor tras peleas UFC. Sin ajuste por época o peso. Sin calibración.',
        )}
      </p>
      <button
        className="ghost-action px-3"
        disabled={card.includes(line) || card.length >= 15}
        onClick={() => change([...card, line])}
      >
        {L(l, 'Adicionar ao card', 'Add to card', 'Ajouter à la carte', 'Añadir a la cartelera')} · {card.length}
        /15
      </button>
      {failed && (
        <p role="alert">
          {L(l, 'Somente nesta sessão', 'This session only', 'Session uniquement', 'Solo esta sesión')}
        </p>
      )}
      {card.map((x) => (
        <div key={x} className="insight-row simulation-row">
          <span>{x}</span>
          <button
            aria-label={L(l, 'Remover', 'Remove', 'Supprimer', 'Eliminar') + ' ' + x}
            onClick={() => change(card.filter((y) => y !== x))}
          >
            ×
          </button>
        </div>
      ))}
      <ShareSheet
        title={L(l, 'Simulação · Auge', 'Simulation · Peaks', 'Simulation · Sommets', 'Simulación · Auge')}
        lines={card.length ? card : [line]}
      />
    </details>
  )
}
