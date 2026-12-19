import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import { useRecentResults } from '../shared/hooks/useRecentResults'
import { setHideSpoilers, useSpoilers } from '../shared/hooks/useSpoilers'
export default function Live() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const hidden = useSpoilers()
  const [org, choose] = useState('')
  const { data, loading, error, checked } = useRecentResults(7, true, 60000, false)
  const events = data?.events || []
  const cards = events.filter((x) => !org || x.org_id === org)
  return (
    <section className="ops sheet">
      <h1 className="font-display text-4xl">
        {L(l, 'Central de resultados', 'Results desk', 'Résultats en direct', 'Central de resultados')}
      </h1>
      <small aria-live="polite">
        {checked && checked.toLocaleTimeString()} ·{' '}
        {L(
          l,
          'Consulta a cada minuto com a página aberta. As fontes podem atrasar.',
          'Checked every minute while visible. Sources may lag.',
          'Vérifié chaque minute si visible. Retards possibles.',
          'Consulta cada minuto con la página visible. Puede haber demoras.',
        )}
      </small>
      <div className="flex flex-wrap gap-2">
        {['', ...new Set(events.map((e) => e.org_id))].map((id) => (
          <button key={id} className="ghost-action px-3" aria-pressed={org === id} onClick={() => choose(id)}>
            {id.toUpperCase() || L(l, 'Todos', 'All', 'Tous', 'Todos')}
          </button>
        ))}
      </div>
      <button className="underline" aria-pressed={hidden} onClick={() => setHideSpoilers(!hidden)}>
        {hidden
          ? L(l, 'Mostrar resultados', 'Show results', 'Afficher les résultats', 'Ver resultados')
          : L(l, 'Ocultar resultados', 'Hide results', 'Masquer les résultats', 'Ocultar resultados')}
      </button>
      {error && <p role="alert">{error}</p>}
      {!cards.length && !error && (
        <p>
          {loading
            ? '…'
            : L(
                l,
                'Sem resultados nos últimos sete dias.',
                'No results in the last seven days.',
                'Aucun résultat depuis sept jours.',
                'Sin resultados en los últimos siete días.',
              )}
        </p>
      )}
      {cards.map((e, i) => (
        <details key={e.org_id + e.name + e.date} open={i === 0}>
          <summary>
            <small>
              {e.date} · {e.org_name} · {e.decided}/{e.total}
            </small>
            {e.name}
          </summary>
          <progress className="w-full" max={e.total || 1} value={e.decided} />
          {e.fights.map((f, j) => (
            <p key={j}>
              <Link
                to={
                  '/bout?' +
                  new URLSearchParams({
                    org: e.org_id,
                    event: e.name,
                    day: e.date,
                    a: f.fighter_1,
                    b: f.fighter_2,
                  })
                }
              >
                {f.fighter_1} × {f.fighter_2}
              </Link>
              {!hidden && (
                <small>
                  {[f.winner, f.method, f.round && 'R' + f.round, f.time].filter(Boolean).join(' · ') || '—'}
                </small>
              )}
            </p>
          ))}
        </details>
      ))}
    </section>
  )
}
