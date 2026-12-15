import { useTranslation } from 'react-i18next'
import { L } from '../i18n/lang'
import { ORG_LIST } from '../shared/data/orgs'
import { formatDate } from '../shared/data/orgFormat'
import { useUpdates } from '../shared/data/watch'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'

export default function Status() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const data = useUpdates()
  return (
    <section className="mx-auto max-w-5xl space-y-4">
      <h1 className="font-display text-4xl">
        {L(l, 'Status dos dados', 'Data status', 'État des données', 'Estado de los datos')}
      </h1>
      <p className="text-sm text-[var(--muted)]">
        {L(
          l,
          'A coleta indica a última consulta bem-sucedida à fonte. Lutas sem resultado dois dias após a data prevista entram em revisão.',
          'Refresh dates show the last successful source check. Fights without results two days after their scheduled date are flagged for review.',
          'La date de collecte indique la dernière consultation réussie. Les combats sans résultat deux jours après la date prévue sont à vérifier.',
          'La fecha de consulta indica la última actualización correcta. Revisamos las peleas sin resultado dos días después de la fecha prevista.',
        )}
      </p>
      {data === undefined ? (
        <LoadingSkeleton />
      ) : !data ? (
        <div role="alert">
          <button className="ghost-action px-3" onClick={() => location.reload()}>
            {L(l, 'Tentar novamente', 'Retry', 'Réessayer', 'Volver a intentar')}
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
          {ORG_LIST.map((o) => {
            const latest = data.latest?.[o.id]
            const check = data.info[o.id]
            const review = data.review?.[o.id]
            return (
              <li key={o.id} className="grid gap-2 py-4 text-sm sm:grid-cols-[1fr_1fr_1fr]">
                <a
                  className="font-semibold underline underline-offset-4"
                  href={o.sourceUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  {o.shortName} ↗
                </a>
                <div>
                  {o.archived ? (
                    L(l, 'Arquivo histórico', 'Historical archive', 'Archives', 'Archivo histórico')
                  ) : check ? (
                    <>
                      {L(l, 'Coleta', 'Refreshed', 'Collecte', 'Consulta')} · {formatDate(check, true, l)}
                    </>
                  ) : (
                    L(
                      l,
                      'Coleta sem data',
                      'Refresh date unavailable',
                      'Date de collecte inconnue',
                      'Sin fecha de consulta',
                    )
                  )}
                  {review?.failed && (
                    <p className="font-semibold">
                      {L(
                        l,
                        'Falha na última tentativa',
                        'Last attempt failed',
                        'Dernière tentative échouée',
                        'Falló el último intento',
                      )}
                    </p>
                  )}
                </div>
                <div>
                  {latest ? (
                    <>
                      {L(l, 'Último resultado', 'Latest result', 'Dernier résultat', 'Último resultado')} ·{' '}
                      {formatDate(latest[0], true, l)}
                    </>
                  ) : (
                    L(
                      l,
                      'Sem resultados registrados',
                      'No results recorded',
                      'Aucun résultat enregistré',
                      'Sin resultados registrados',
                    )
                  )}
                  {review && review.pending > 0 && (
                    <p className="font-semibold">
                      {L(l, 'Lutas em revisão', 'Fights under review', 'Combats à vérifier', 'Peleas en revisión')}{' '}
                      · {review.pending}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
