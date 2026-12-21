import { useEffect, useState } from 'react'
import { L, localeTag } from '../../i18n/lang'
import { SavedPredictionFactors } from './SavedPredictionFactors'
import { usePrediction } from '../../shared/hooks/usePrediction'
import { getFighterPerformance, getFighterProfile, getHeadToHead } from '../../shared/services/api'
import type { ResultFight, FighterProfile, FighterPerformance, HeadToHeadResponse } from '../../shared/types/api'
import { FighterAvatar } from '../../shared/components/FighterAvatar'
import { StyleComparison } from '../../shared/components/StyleComparison'
import { useSpoilers } from '../../shared/hooks/useSpoilers'
import { formatProbabilityPair } from '../../shared/data/probability'
import { levelLabel } from '../../shared/data/confidenceText'
import './report.css'

type Stats = {
  fighters: (FighterProfile | null)[]
  form: (FighterPerformance | null)[]
  common: HeadToHeadResponse | null
  index: Record<string, [number]>
}
type Metric = [string, number | null, number | null]
export function Report({ fight, lang, event }: { fight: ResultFight; lang: string; event: string }) {
  const a = fight.fighter_1,
    b = fight.fighter_2
  const [stats, setStats] = useState<Stats>()
  const hidden = useSpoilers()
  const { prediction, loading, error, runPrediction } = usePrediction()
  useEffect(() => {
    let active = true
    Promise.all([
      Promise.all([a, b].map((n) => getFighterProfile(n).catch(() => null))),
      Promise.all([a, b].map((n) => getFighterPerformance(n).catch(() => null))),
      getHeadToHead(a, b).catch(() => null),
      fetch('/performance-index.json')
        .then((r) => r.json())
        .catch(() => ({})),
    ]).then(([fighters, form, common, index]) => {
      if (active) setStats({ fighters, form, common, index })
    })
    return () => {
      active = false
    }
  }, [a, b])
  const [left, right] = stats?.fighters ?? []
  const pick = fight.pick
  const p = pick?.predicted_winner === a ? pick.confidence : pick?.predicted_winner === b ? 1 - pick.confidence : null
  const prob = p === null ? null : formatProbabilityPair(p, 1 - p)
  const pct = (x?: number | null) => (x == null ? null : Math.round(x * 100))
  const rows: Metric[] = [
    [
      L(lang, 'Precisão de golpes', 'Strike accuracy', 'Précision des frappes', 'Precisión de golpes'),
      pct(left?.sig_str_acc),
      pct(right?.sig_str_acc),
    ],
    [
      L(lang, 'Defesa de quedas', 'Takedown defense', 'Défense de lutte', 'Defensa de derribos'),
      pct(left?.takedown_defense),
      pct(right?.takedown_defense),
    ],
    [
      L(lang, 'Defesa de golpes', 'Striking defense', 'Défense debout', 'Defensa de golpes'),
      pct(left?.striking_defense),
      pct(right?.striking_defense),
    ],
  ]
  if (!hidden) rows.push(['Vektor Index', stats?.index[a]?.[0] ?? null, stats?.index[b]?.[0] ?? null])
  const value = (v: number | null, label: string) =>
    v == null ? '—' : v.toLocaleString(localeTag(lang)) + (label === 'Vektor Index' ? '' : '%')
  const confidence = pick?.snapshot?.data_confidence
  const quality = confidence
    ? levelLabel(
        confidence.level,
        L(lang, 'Dados suficientes', 'Sufficient data', 'Données suffisantes', 'Datos suficientes'),
        lang,
      )
    : L(lang, 'Amostra não informada', 'Sample not reported', 'Échantillon inconnu', 'Muestra desconocida')
  const result = (r: string | null) =>
    r === 'win' ? L(lang, 'V', 'W', 'V', 'V') : r === 'loss' ? L(lang, 'D', 'L', 'D', 'D') : '–'
  const recent = stats?.form.map(
    (f) =>
      f?.last_performances
        .slice(0, 5)
        .map((r) => result(r.result))
        .join(' · ') || '—',
  )
  function download() {
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1350
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#f7f6f3'
    ctx.fillRect(0, 0, 1080, 1350)
    function textLine(
      t: string,
      y: number,
      size: number,
      x = 540,
      align: CanvasTextAlign = 'center',
      color = '#191918',
      width = 960,
    ) {
      if (!ctx) return
      ctx.textAlign = align
      ctx.font = 'bold ' + size + 'px sans-serif'
      ctx.fillStyle = color
      ctx.fillText(t, x, y, width)
    }
    textLine('VEKTOR    /    FIGHT REPORT', 100, 32, 540, 'center', '#a3231b')
    textLine(event, 178, 38)
    textLine(a + '   vs.   ' + b, 310, 57)
    textLine(prob?.join('     /     ') ?? '—', 450, 84)
    if (p !== null) {
      ctx.fillStyle = '#1c4399'
      ctx.fillRect(65, 481, 950, 9)
      ctx.fillStyle = '#a3231b'
      ctx.fillRect(65, 481, Math.round(950 * p), 9)
    }
    textLine(
      L(lang, 'Estatísticas atuais', 'Current statistics', 'Statistiques actuelles', 'Estadísticas actuales'),
      545,
      26,
      540,
      'center',
      '#535353',
    )
    rows.forEach(([label, x, y], i) => {
      const top = 605 + i * 108
      textLine(label, top, 32)
      textLine(value(x, label), top, 43, 65, 'left', '#a3231b')
      textLine(value(y, label), top, 43, 1015, 'right', '#1c4399')
    })
    if (!hidden && recent) textLine(recent.join('      /      '), 993, 28)
    textLine(quality, 1050, 30)
    if (!hidden && fight.winner)
      textLine(L(lang, 'Venceu', 'Winner', 'Victoire', 'Ganador') + ' · ' + fight.winner, 1150, 38)
    textLine('vektormma.com', 1280, 32)
    const link = document.createElement('a')
    link.href = canvas.toDataURL()
    link.download = 'vektor-fight-report.png'
    link.click()
  }
  return (
    <section className="fight-report">
      <div className="report-actions">
        <h2>Vektor Fight Report</h2>
        <button type="button" onClick={() => window.print()}>
          {L(lang, 'Imprimir / PDF', 'Print / PDF', 'Imprimer / PDF', 'Imprimir / PDF')}
        </button>
        <button type="button" disabled={!stats} onClick={download}>
          {L(lang, 'Salvar imagem', 'Save image', 'Enregistrer l’image', 'Guardar imagen')}
        </button>
      </div>
      <div className="report-corners">
        {[a, b].map((name, i) => (
          <div key={name}>
            <FighterAvatar name={name} imageUrl={stats?.fighters[i]?.image_url ?? null} className="h-16 w-14" />
            <strong>{name}</strong>
            <b>{prob?.[i] ?? '—'}</b>
          </div>
        ))}
      </div>
      {p !== null && (
        <div className="report-split">
          <i style={{ width: p * 100 + '%' }} />
        </div>
      )}
      <p>{quality}</p>
      {pick?.snapshot?.factors.length ? (
        <p>
          {L(
            lang,
            'Explicação SHAP registrada abaixo',
            'Saved SHAP explanation below',
            'Explication SHAP enregistrée ci-dessous',
            'Explicación SHAP registrada abajo',
          )}
        </p>
      ) : null}
      {!hidden && fight.outcome === 'win' && pick?.correct != null && (
        <strong>
          {pick.correct
            ? L(lang, 'Previsão correta', 'Correct prediction', 'Pronostic correct', 'Pronóstico correcto')
            : L(lang, 'Previsão incorreta', 'Incorrect prediction', 'Pronostic incorrect', 'Pronóstico incorrecto')}
        </strong>
      )}
      <h3>{L(lang, 'Estatísticas atuais', 'Current statistics', 'Statistiques actuelles', 'Estadísticas actuales')}</h3>
      {rows.map(([label, x, y]) => (
        <div key={label} className="report-metric">
          <b>{value(x, label)}</b>
          <span>{label}</span>
          <b>{value(y, label)}</b>
          {x != null && y != null && (
            <>
              <i style={{ width: x + '%' }} />
              <i style={{ width: y + '%' }} />
            </>
          )}
        </div>
      ))}
      {!hidden && stats && (
        <>
          <div className="report-metric">
            <b>{recent?.[0]}</b>
            <span>{L(lang, 'Últimas cinco', 'Last five', 'Cinq derniers', 'Últimas cinco')}</span>
            <b>{recent?.[1]}</b>
          </div>
          <h3>{L(lang, 'Adversários em comum', 'Common opponents', 'Adversaires communs', 'Rivales en común')}</h3>
          {stats.common?.common_opponents.length ? (
            stats.common.common_opponents.map((o) => (
              <div className="report-metric" key={o.opponent}>
                <b>{result(o.fighter_a_result)}</b>
                <span>{o.opponent}</span>
                <b>{result(o.fighter_b_result)}</b>
              </div>
            ))
          ) : (
            <p>
              {stats.common
                ? L(lang, 'Nenhum registrado', 'None recorded', 'Aucun enregistré', 'Ninguno registrado')
                : '—'}
            </p>
          )}
        </>
      )}
      {fight.outcome === 'pending' && !pick?.snapshot?.factors?.length && (
        <section className="current-model">
          <button
            type="button"
            disabled={loading}
            className="ghost-action min-h-11 px-3"
            onClick={() => void runPrediction(a, b)}
          >
            {L(
              lang,
              'Calcular cenário atual com SHAP',
              'Calculate current scenario with SHAP',
              'Calculer le scénario actuel avec SHAP',
              'Calcular escenario actual con SHAP',
            )}
          </button>
          {error && <p role="alert">{error}</p>}
          {prediction && (
            <>
              <h3>
                {L(lang, 'Simulação atual', 'Current simulation', 'Simulation actuelle', 'Simulación actual')} ·{' '}
                {prediction.predicted_winner} ·{' '}
                {formatProbabilityPair(prediction.probability, 1 - prediction.probability)[0]}
              </h3>
              <SavedPredictionFactors
                lang={lang}
                snapshot={{
                  fighter_a: a,
                  fighter_b: b,
                  factors: prediction.main_factors,
                  data_confidence: prediction.data_confidence,
                }}
              />
            </>
          )}
        </section>
      )}
      {left && right && <StyleComparison fighterA={left} fighterB={right} />}
    </section>
  )
}
