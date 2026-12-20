import { getDivisionName } from '../shared/data/divisions'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import { useStats } from './Competition'

type Table = [string, number, number | string][]
type Report = {
  day: string
  drift: number[]
  striking: Record<string, [string, number, number][]>
  changes: Table
  ranked: Table
  streaks: Table
  groups: [string, number, number, number, number][]
  versions: [string, string, string, number, number, number][]
  windows: number[]
}

export function Insights({ model = false }: { model?: boolean }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [open, set] = useState(false)
  return (
    <details className="arena analysis-desk" onToggle={(e) => set(e.currentTarget.open)}>
      <summary>
        {model
          ? L(
              l,
              'Versões e erros do modelo',
              'Model versions and errors',
              'Versions et erreurs du modèle',
              'Versiones y errores del modelo',
            )
          : 'Vektor Intelligence · UFC'}
      </summary>
      {open && <ReportBody model={model} />}
    </details>
  )
}
function ReportBody({ model }: { model: boolean }) {
  const {
    i18n: { language: l },
  } = useTranslation()
  const t = (...args: [string, string, string, string]) => L(l, ...args)
  const data = useStats<Report>('/intelligence')
  const [tab, set] = useState(0)
  const [division, select] = useState('')
  if (!data?.day)
    return (
      <p role="status">
        {data === undefined
          ? '…'
          : t('Dados indisponíveis', 'Data unavailable', 'Données indisponibles', 'Datos no disponibles')}
      </p>
    )
  const pct = (x: number) => x.toLocaleString(l, { style: 'percent', maximumFractionDigits: 1 })
  if (model)
    return (
      <>
        <p>
          {t(
            'Previsões registradas e resolvidas, sem testes retrospectivos. Quanto menores os erros, melhor. Log loss penaliza mais os erros de alta confiança. O traço indica versão sem identificação.',
            'Settled logged picks only, excluding backtests. Lower is better. Log loss penalizes confident mistakes more heavily. A dash means unknown version.',
            'Pronostics enregistrés et résolus, hors tests rétrospectifs. Plus bas est préférable. Log loss pénalise les erreurs confiantes. Tiret pour une version inconnue.',
            'Pronósticos registrados y resueltos, sin pruebas retrospectivas. Menos es mejor. Log loss penaliza errores de alta confianza. Guion para versión desconocida.',
          )}
        </p>
        {data.versions.map(([name, start, end, n, brier, loss]) => (
          <div className="insight-row" key={name}>
            <span>
              <b>{name}</b> · n={n}
              <small>
                {start} → {end}
              </small>
            </span>
            <span>
              Brier {brier.toLocaleString(l, { maximumFractionDigits: 4 })}
              <small>Log loss {loss.toLocaleString(l, { maximumFractionDigits: 4 })}</small>
            </span>
          </div>
        ))}
        {data.drift?.length === 3 && (
          <p>
            {t(
              'Mudança na distribuição de idade entre dois períodos consecutivos de 365 dias. Distância de variação total, de 0% (igual) a 100% (sem sobreposição). Apenas idades conhecidas.',
              'Age distribution shift across two consecutive 365-day periods. Total variation distance from 0% (equal) to 100% (no overlap). Known ages only.',
              'Évolution des âges sur deux périodes de 365 jours. Variation totale de 0 % (identique) à 100 % (sans chevauchement). Âges connus.',
              'Cambio de edad en dos períodos de 365 días. Variación total de 0 % (igual) a 100 % (sin solapamiento). Edades conocidas.',
            )}{' '}
            <b>{pct(data.drift[2])}</b> · n={data.drift[0]} → {data.drift[1]}
          </p>
        )}
        {data.windows.length === 2 && (
          <p>
            {t(
              'Confiança média em dois blocos consecutivos de 30 lutas, do anterior ao recente. A variação isolada não comprova mudança nos dados.',
              'Mean confidence in two consecutive groups of 30 fights, earlier to latest. A shift alone does not prove data drift.',
              'Confiance moyenne de deux groupes de 30 combats, du précédent au récent. Un écart seul ne prouve pas une dérive.',
              'Confianza media de dos grupos de 30 peleas, del anterior al reciente. Un cambio no prueba una deriva.',
            )}{' '}
            <b>{data.windows.map(pct).join(' → ')}</b>
          </p>
        )}
      </>
    )
  const divisions = Object.keys(data.striking ?? {})
  const current = division || divisions[0]
  const tabs = [
    t('Evolução · 365 dias', 'Growth · 365 days', 'Progression · 365 jours', 'Progreso · 365 días'),
    t('Vitórias seguidas', 'Win streaks', 'Victoires consécutives', 'Victorias seguidas'),
    t('Contra ranqueados', 'Against ranked opponents', 'Face aux classés', 'Contra clasificados'),
    t('Idade', 'Age', 'Âge', 'Edad'),
    t('Altura', 'Height', 'Taille', 'Altura'),
    t('Envergadura', 'Reach', 'Allonge', 'Alcance'),
  ]
  const list = [data.changes, data.streaks, data.ranked][tab]
  return (
    <>
      <select
        className="soft-input w-full p-3"
        aria-label="Vektor Intelligence"
        value={tab}
        onChange={(e) => set(Number(e.target.value))}
      >
        {tabs.map((x, i) => (
          <option key={x} value={i}>
            {x}
          </option>
        ))}
      </select>
      <p>
        {[
          t(
            'Ganho de pontos Vektor com histórico anterior e pelo menos duas lutas no período.',
            'Vektor points gained with prior history and at least two bouts in the period.',
            'Gain Vektor avec historique et deux combats minimum.',
            'Puntos Vektor ganados con historial y dos peleas como mínimo.',
          ),
          t(
            'Vitórias consecutivas em lutas decididas e data da última luta nos últimos 365 dias.',
            'Consecutive wins in decided bouts and last fight date within 365 days.',
            'Victoires sur combats décidés et dernier combat depuis 365 jours.',
            'Victorias en peleas decididas y última pelea en 365 días.',
          ),
          t(
            'Vitórias / lutas contra top 15 ou campeão com ranking observado nos 30 dias anteriores. Cobertura parcial.',
            'Wins / fights against top 15 or champion observed in the prior 30 days. Partial coverage.',
            'Victoires / combats contre le top 15 ou champion observé dans les 30 jours précédents. Couverture partielle.',
            'Victorias / peleas contra top 15 o campeón registrado en los 30 días previos. Cobertura parcial.',
          ),
        ][tab] ??
          t(
            'Vitórias por participação em lutas decididas. Mínimo de 30 registros conhecidos por faixa, todas as categorias.',
            'Wins per appearance in decided bouts. At least 30 known observations per group across divisions.',
            'Victoires par participation. Au moins 30 observations connues par groupe, toutes catégories.',
            'Victorias por participación. Mínimo 30 registros conocidos por grupo, todas las categorías.',
          )}{' '}
        · {data.day}
      </p>
      {list
        ? list.map(([name, v, n]) => (
            <div key={name} className="insight-row">
              <b>{name}</b>
              <span>
                {tab === 0 ? '+' : ''}
                {v}
                {tab === 0 ? ' · n=' : tab === 1 ? ' · ' : ' / '}
                {n}
              </span>
            </div>
          ))
        : data.groups
            .filter((g) => g[0] === ['age', 'height', 'reach'][tab - 3])
            .map(([, a, b, w, n]) => (
              <div className="insight-row" key={a}>
                <b>
                  {a}–{b}
                  {tab === 3 ? '' : ' cm'}
                </b>
                <span>
                  {w}/{n} · {pct(w / n)}
                </span>
              </div>
            ))}
      {current && (
        <details className="vektor-export">
          <summary>
            {t(
              'Precisão dos golpes significativos',
              'Significant strike accuracy',
              'Précision des frappes significatives',
              'Precisión de golpes significativos',
            )}
          </summary>
          <p>
            {t(
              'Pelo menos cinco lutas decididas e 300 tentativas registradas na categoria.',
              'At least five decided fights and 300 recorded attempts in this division.',
              'Au moins cinq combats décidés et 300 tentatives dans la catégorie.',
              'Al menos cinco peleas decididas y 300 intentos registrados en la categoría.',
            )}
          </p>
          <select
            aria-label={t('Categoria', 'Division', 'Catégorie', 'Categoría')}
            value={current}
            onChange={(e) => select(e.target.value)}
          >
            {divisions.map((d) => (
              <option key={d} value={d}>
                {getDivisionName(d, l)}
              </option>
            ))}
          </select>
          {data.striking[current]?.map(([name, hit, total]) => (
            <div className="insight-row" key={name}>
              <b>{name}</b>
              <span>
                {hit}/{total} · {pct(hit / total)}
              </span>
            </div>
          ))}
        </details>
      )}
      {!list?.length && tab < 3 && <p>—</p>}
    </>
  )
}
