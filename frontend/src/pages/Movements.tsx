import { getDivisionName } from '../shared/data/divisions'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { L, localeTag } from '../i18n/lang'
import { ORGS, ORG_LIST } from '../shared/data/orgs'
import { follows, useUpdates, useWatch } from '../shared/data/watch'

export default function Movements() {
  const {
    i18n: { language: l },
  } = useTranslation()
  const data = useUpdates()
  const { matched: saved } = useWatch()
  const [org, setOrg] = useState('')
  const [kind, setKind] = useState('bout')
  const [limit, setLimit] = useState(20)
  const [query, setQuery] = useState('')
  const labels: Record<string, string> = {
    division: L(
      l,
      'Outra categoria na próxima luta',
      'Next fight at a different weight',
      'Prochain combat dans une autre catégorie',
      'Próxima pelea en otro peso',
    ),
    return: L(
      l,
      'Retornos após 1 ano ou mais',
      'Returns after 1+ year',
      'Retours après au moins un an',
      'Regresos tras un año o más',
    ),
    bout: L(l, 'Lutas marcadas', 'Booked fights', 'Combats prévus', 'Peleas programadas'),
    debut: L(l, 'Estreias', 'Debuts', 'Débuts', 'Debuts'),
    signing: L(l, 'Contratações', 'Signings', 'Recrutements', 'Fichajes'),
    transfer: L(l, 'Transferências', 'Transfers', 'Transferts', 'Traspasos'),
    released: L(l, 'Dispensas', 'Releases', 'Départs', 'Bajas'),
    retired: L(l, 'Aposentadorias', 'Retirements', 'Retraites', 'Retiros'),
    replacement: L(l, 'Substituições', 'Replacements', 'Remplacements', 'Sustituciones'),
    cancelled: L(l, 'Cancelamentos', 'Cancellations', 'Annulations', 'Cancelaciones'),
    former: L(l, 'Saídas', 'Departures', 'Départs', 'Salidas'),
  }
  const rows =
    data?.feed
      .filter(
        ([, id, type, name, event]) =>
          (!org || org === id) &&
          kind === type &&
          (name + ' ' + event).toLowerCase().includes(query.trim().toLowerCase()),
      )
      .sort(([a], [b]) =>
        ['bout', 'division', 'return'].includes(kind) ? a.localeCompare(b) : b.localeCompare(a),
      ) ?? []
  const input = 'min-w-0 min-h-11 rounded-md border border-[var(--rule)] bg-[var(--panel)] px-3 text-sm'
  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <Link to="/mma">← {L(l, 'Agenda', 'Schedule', 'Calendrier', 'Agenda')}</Link>
      <h1 className="font-display text-4xl">
        {L(l, 'Movimentações', 'Roster and fight updates', 'Mouvements et combats', 'Movimientos')}
      </h1>
      <div className="grid gap-2 sm:grid-cols-3" onChange={() => setLimit(20)}>
        <select
          className={input}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          aria-label={L(l, 'Tipo', 'Type', 'Type', 'Tipo')}
        >
          {Object.entries(labels).map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
        <select
          className={input}
          value={org}
          onChange={(e) => setOrg(e.target.value)}
          aria-label={L(l, 'Organização', 'Organization', 'Organisation', 'Organización')}
        >
          <option value="">
            {L(
              l,
              'Todas as organizações',
              'All organizations',
              'Toutes les organisations',
              'Todas las organizaciones',
            )}
          </option>
          {ORG_LIST.map((o) => (
            <option key={o.id} value={o.id}>
              {o.shortName}
            </option>
          ))}
        </select>
        <input
          type="search"
          className={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={L(l, 'Atleta ou evento', 'Fighter or event', 'Athlète ou événement', 'Atleta o evento')}
        />
      </div>
      {kind === 'transfer' && (
        <p className="text-sm text-[var(--muted)]">
          {L(
            l,
            'A data indica a estreia na nova organização.',
            'Dates refer to the first fight in the new promotion.',
            'La date correspond au premier combat dans la nouvelle organisation.',
            'La fecha indica el debut en la nueva organización.',
          )}
        </p>
      )}
      <div
        aria-live="polite"
        className="divide-y divide-[var(--rule)] rounded-lg border border-[var(--rule)] bg-[var(--panel)]"
      >
        {!rows.length && (
          <p className="p-5 text-[var(--muted)]">
            {data === undefined
              ? '…'
              : data === null
                ? L(l, 'Falha ao carregar', 'Could not load', 'Échec du chargement', 'Error al cargar')
                : L(
                    l,
                    'Nenhum registro confirmado para esses filtros.',
                    'No confirmed entries match these filters.',
                    'Aucune donnée confirmée pour ces filtres.',
                    'No hay registros confirmados para estos filtros.',
                  )}
          </p>
        )}
        {rows.slice(0, limit).map(([date, id, type, name, detail], i) => (
          <article
            key={i}
            className="grid items-center gap-1 p-4 transition-colors hover:bg-[var(--panel-hover)] sm:grid-cols-[9rem_1fr_auto]"
          >
            <span className="text-sm text-[var(--muted)]">
              {!date && L(l, 'Sem data confirmada', 'Date unconfirmed', 'Date à confirmer', 'Fecha sin confirmar')}
              {date && new Date(date + 'T12:00:00Z').toLocaleDateString(localeTag(l), { timeZone: 'UTC' })}
            </span>
            <div>
              <strong>
                {follows(saved, id, name.split(' × ')) ? '★ ' : ''}
                {name}
              </strong>
              {detail !== ORGS[id].shortName && (
                <p className="text-sm text-[var(--muted)]">
                  {type === 'division'
                    ? detail
                        .split(' → ')
                        .map((d) => getDivisionName(d, l))
                        .join(' → ')
                    : type === 'return'
                      ? L(l, 'Última luta no UFC', 'Last UFC fight', 'Dernier combat UFC', 'Última pelea UFC') +
                        ' · ' +
                        new Date(detail + 'T12:00Z').toLocaleDateString(localeTag(l), { timeZone: 'UTC' })
                      : detail}
                </p>
              )}
              {['division', 'return'].includes(type) && (
                <p className="text-sm text-[var(--muted)]">
                  UFC Stats · ESPN{' '}
                  {data?.info.ufc &&
                    ' · ' +
                      L(l, 'Consulta', 'Checked', 'Vérifié', 'Consulta') +
                      ' ' +
                      new Date(data.info.ufc + 'T12:00Z').toLocaleDateString(localeTag(l), { timeZone: 'UTC' })}
                </p>
              )}
              {data?.sources?.[[id, date, type, name].join('|')] && (
                <a
                  className="underline"
                  href={data.sources[[id, date, type, name].join('|')]}
                  rel="noreferrer"
                  target="_blank"
                >
                  {L(l, 'Fonte', 'Source', 'Source', 'Fuente')} ↗
                </a>
              )}
            </div>
            <Link
              className="text-sm font-semibold underline underline-offset-4"
              to={
                type === 'cancelled'
                  ? id === 'ufc' ? '/cancelled-fights' : ORGS[id].basePath + '/events'
                  : ['bout', 'return', 'division'].includes(type)
                    ? ORGS[id].basePath + '/events'
                    : '/mma?view=search&q=' + encodeURIComponent(name.split(' → ').pop()!)
              }
            >
              {ORGS[id].shortName} ↗
            </Link>
          </article>
        ))}
      </div>
      {rows.length > limit && (
        <button className="ghost-action px-4" onClick={() => setLimit(limit + 20)}>
          {L(l, 'Ver mais', 'Show more', 'Voir plus', 'Ver más')}
        </button>
      )}
    </section>
  )
}
