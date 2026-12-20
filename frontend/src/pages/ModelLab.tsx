import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import report from '../shared/data/temporal.json'

export function ModelLab() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const t = (...args: [string, string, string, string]) => L(l, ...args)
  const labels: Record<string, string> = {
    age_diff: t('Idade', 'Age', 'Âge', 'Edad'),
    reach_diff: t('Envergadura', 'Reach', 'Allonge', 'Alcance'),
    elo_diff: 'Elo',
    ufc_fights_diff: t('Lutas no UFC', 'UFC bouts', 'Combats UFC', 'Peleas UFC'),
    td_per_15_diff: t(
      'Quedas por 15 min',
      'Takedowns per 15 min',
      'Amenées au sol par 15 min',
      'Derribos por 15 min',
    ),
    sig_per_min_diff: t(
      'Golpes significativos por minuto',
      'Significant strikes per minute',
      'Frappes significatives par minute',
      'Golpes significativos por minuto',
    ),
    sig_absorbed_per_min_diff: t(
      'Golpes significativos recebidos por minuto',
      'Significant strikes absorbed per minute',
      'Frappes significatives subies par minute',
      'Golpes significativos recibidos por minuto',
    ),
  }
  const [index, select] = useState(report.length - 1)
  const row = report[index]
  const fmt = (v: number) => v.toLocaleString(l, { maximumFractionDigits: 4 })
  return (
    <details className="arena analysis-desk" id="model-lab">
      <summary>Model Lab · UFC</summary>
      <p>
        {t(
          'Simulações retrospectivas, separadas dos palpites publicados. Cada algoritmo treinou e foi calibrado com lutas anteriores ao período selecionado. Compare o erro das probabilidades. Menor é melhor.',
          'Retrospective experiments, separate from published predictions. Training and calibration used fights before each test period. Lower probability errors are better.',
          'Tests rétrospectifs distincts des pronostics publiés. Entraînement et calibration avant chaque période. Les erreurs les plus faibles sont préférables.',
          'Pruebas retrospectivas separadas de los pronósticos publicados. Entrenamiento y calibración anteriores a cada período. Menos error es mejor.',
        )}
      </p>
      <select
        className="soft-input w-full"
        aria-label={t('Período de teste', 'Test window', 'Période de test', 'Período de prueba')}
        value={index}
        onChange={(e) => select(Number(e.target.value))}
      >
        {report.map((r, i) => (
          <option key={r.start} value={i}>
            {r.start} → {r.end} · n={r.n}
          </option>
        ))}
      </select>
      <p className="text-sm">
        {t(
          'As barras mostram a porcentagem de vencedores previstos corretamente. A fração conta os erros entre os palpites com probabilidade de pelo menos 75%.',
          'Bars show how often the predicted winner won. The fraction counts misses among predictions with at least 75% probability.',
          'Les barres indiquent le taux de bons pronostics. La fraction compte les erreurs parmi les pronostics avec au moins 75 % de probabilité.',
          'Las barras muestran el porcentaje de ganadores acertados. La fracción cuenta los errores entre pronósticos con al menos un 75 % de probabilidad.',
        )}
      </p>
      {Object.entries(row.models)
        .sort((a, b) => a[1].log_loss - b[1].log_loss)
        .map(([name, r]) => (
          <div className="insight-row" key={name}>
            <span>
              <b>{name}</b>
              <small>
                Log loss {fmt(r.log_loss)} · Brier {fmt(r.brier)}
              </small>
            </span>
            <span>
              {r.accuracy.toLocaleString(l, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <span className="my-1 block h-1.5 w-full bg-[var(--rule)]" aria-hidden="true">
                <span className="block h-full bg-[var(--ink)]" style={{ width: `${r.accuracy * 100}%` }} />
              </span>
              <small>
                {t('Erros', 'Misses', 'Erreurs', 'Errores')} ≥75% · {r.misses}/{r.confident}
              </small>
            </span>
          </div>
        ))}
      <p>
        {t(
          'Método de vitória · KO/TKO, finalização ou decisão. Log loss do experimento e da frequência de referência',
          'Win method · KO/TKO, submission or decision. Experimental and baseline frequency log loss',
          'Méthode · KO/TKO, soumission ou décision. Log loss du test et de la fréquence de référence',
          'Método · KO/TKO, sumisión o decisión. Log loss experimental y de frecuencia de referencia',
        )}{' '}
        · {fmt(row.method.loss)} / {fmt(row.method.prior)} · n={row.method.n}
      </p>
      <small>
        {t(
          'Cinco variáveis mais importantes por permutação',
          'Top five features by permutation',
          'Cinq variables principales par permutation',
          'Cinco variables principales por permutación',
        )}{' '}
        · HistGradientBoosting
      </small>
      <p>{row.features.map((f) => labels[f] ?? f.replaceAll('_', ' ')).join(' · ')}</p>
    </details>
  )
}
