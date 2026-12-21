import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { L, localeTag } from '../i18n/lang'
import { forecastArchive } from '../shared/services/api'
import { getDivisionName } from '../shared/data/divisions'
import { formatProbability } from '../shared/data/probability'
export function ForecastHistory() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const [rows, set] = useState<Awaited<ReturnType<typeof forecastArchive>>>()
  const [status, change] = useState('')
  const [division, filter] = useState('')
  const [misses, toggle] = useState(false)
  const [limit, more] = useState(20)
  async function load() {
    change('loading')
    try {
      set(await forecastArchive())
      change('')
    } catch {
      change('error')
    }
  }
  const divisions = [...new Set(rows?.map((r) => r.division || '—'))].sort()
  const summary = divisions
    .map((key) => {
      const group = rows?.filter((r) => (r.division || '—') === key) ?? []
      const hits = group.filter((r) => r.correct).length
      return { key, hits, total: group.length, rate: Math.round((100 * hits) / group.length) }
    })
    .sort((a, b) => b.total - a.total)
  const list = rows?.filter((r) => !division || (r.division || '—') === division) ?? []
  const filtered = list.filter((r) => !misses || !r.correct)
  const months = [...new Set(list.map((r) => r.event_date.slice(0, 7)))]
  return (
    <details
      className="arena"
      onToggle={(e) => {
        if (e.currentTarget.open && !rows && !status) void load()
      }}
    >
      <summary>
        {L(
          l,
          'Histórico completo por mês e categoria',
          'Full history by month and division',
          'Historique par mois et catégorie',
          'Historial por mes y división',
        )}
      </summary>
      {status === 'loading' && <p role="status">{L(l,'Carregando histórico…','Loading history…','Chargement…','Cargando historial…')}</p>}
      {status === 'error' && (
        <button className="ghost-action px-4" onClick={load}>
          {L(l, 'Tentar novamente', 'Retry', 'Réessayer', 'Reintentar')}
        </button>
      )}
      {rows && (
        <div className="space-y-3">
          {!rows.length && <p>{L(l,'Nenhuma previsão apurada.','No settled predictions.','Aucun pronostic évalué.','Sin predicciones evaluadas.')}</p>}
          {summary.length > 0 && (
            <details className="division-report">
              <summary>
                {L(
                  l,
                  'Comparar acertos por categoria',
                  'Compare accuracy by division',
                  'Comparer la précision par catégorie',
                  'Comparar aciertos por categoría',
                )}
              </summary>
              <p>
                {L(
                  l,
                  'Histórico completo. Poucas lutas tornam a taxa menos estável.',
                  'Full archive. Small samples make rates less stable.',
                  'Historique complet. Les petits échantillons donnent des taux moins stables.',
                  'Historial completo. Las muestras pequeñas dan tasas menos estables.',
                )}
              </p>
              {summary.map(({ key, hits, total, rate }) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={division === key}
                  onClick={() => {
                    filter(division === key ? '' : key)
                    more(20)
                  }}
                >
                  <span>{key === '—' ? key : getDivisionName(key, l)}</span>
                  <span>
                    {hits}/{total}
                  </span>
                  <strong>{rate}%</strong>
                </button>
              ))}
            </details>
          )}
          <select
            aria-label={L(l, 'Categoria', 'Division', 'Catégorie', 'División')}
            className="soft-input w-full p-3"
            value={division}
            onChange={(e) => {
              filter(e.target.value)
              more(20)
            }}
          >
            <option value="">
              {L(l, 'Todas as categorias', 'All divisions', 'Toutes les catégories', 'Todas las divisiones')}
            </option>
            {divisions.map((d) => (
              <option key={d} value={d}>
                {d === '—' ? d : getDivisionName(d, l)}
              </option>
            ))}
          </select>
          {months.length > 0 && <h3 className="font-bold">{L(l,'Acertos por mês','Monthly accuracy','Précision mensuelle','Aciertos por mes')}</h3>}
          {months.map((m) => {
            const fights = list.filter((r) => r.event_date.startsWith(m))
            const n = fights.filter((f) => f.correct).length
            const pct = Math.round((100 * n) / fights.length)
            return (
              <div className="flex items-center gap-3 tabular-nums" key={m}>
                <time className="w-24 text-sm" dateTime={m}>{new Date(m+'-01T00:00:00').toLocaleDateString(localeTag(l),{ month:'short', year:'numeric' })}</time>
                <div className="h-2 flex-1 bg-[var(--track)]">
                  <div className="h-full bg-[var(--brand-action)]" style={{ width: pct + '%' }} />
                </div>
                <b>
                  {n}/{fights.length} · {pct}%
                </b>
              </div>
            )
          })}
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={misses} onChange={(e) => toggle(e.target.checked)} />
            {L(l, 'Listar só os erros', 'List misses only', 'Afficher les erreurs', 'Mostrar solo errores')} ·{' '}
            {filtered.length}
          </label>
          <ol>
            {filtered.slice(0, limit).map((r, i) => (
              <li key={i} className="night-row">
                <div>
                  <small>
                    {r.event_date} · {r.division ? getDivisionName(r.division, l) : '—'}
                  </small>
                  <strong>
                    {r.fighter_1} × {r.fighter_2}
                  </strong>
                </div>
                <div>
                  <small>Vektor</small>
                  {r.predicted_winner} · {formatProbability(r.confidence)}
                </div>
                <div>
                  <small>{L(l, 'Vencedor', 'Winner', 'Vainqueur', 'Ganador')}</small>
                  {r.correct ? '✓' : '✕'} {r.winner}
                </div>
              </li>
            ))}
          </ol>
          {limit < filtered.length && (
            <button className="ghost-action px-4" onClick={() => more(limit + 20)}>
              {L(l, 'Ver mais', 'Show more', 'Voir plus', 'Ver más')}
            </button>
          )}
        </div>
      )}
    </details>
  )
}
