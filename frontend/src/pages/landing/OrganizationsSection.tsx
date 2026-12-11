import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L, localeTag } from '../../i18n/lang'
import { ARCHIVE_YEARS, DIRECTORY_ORDER, orgCoverage, orgPath, type OrgConfig } from '../../shared/data/orgs'

/** The directory names the kind of content plainly: "Historical archive · 2009–2023" for Bellator, not the archive's title. */
function directoryLabel(org: OrgConfig, lang: string): string {
  const years = ARCHIVE_YEARS[org.id]
  const label = L(lang, 'Arquivo histórico', 'Historical archive', 'Archives historiques', 'Archivo histórico')
  return years ? `${label}\u00a0·\u00a0${years}` : label
}

/**
 * The directory of every organization the project covers. It is built from the configuration alone, so it works while the
 * API is down: next events, fight counts and rankings belong to each organization's own page. The ones with predictions
 * come first, with the same weight as the others.
 */
export function OrganizationsSection() {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const withPredictions = DIRECTORY_ORDER.filter((org) => orgCoverage(org) === 'predictions').map((org) => org.shortName)
  const list = new Intl.ListFormat(localeTag(lang), { style: 'long', type: 'conjunction' }).format(withPredictions)

  return (
    <section id="organizations-grid" className="scroll-mt-24 border-t border-[var(--rule)] pt-4 sm:pt-5" aria-labelledby="organizations-title">
      <h2 id="organizations-title" className="font-sans text-lg font-bold leading-tight sm:text-xl">
        {L(lang, 'Organizações', 'Organizations', 'Organisations', 'Organizaciones')}
      </h2>
      <p className="mt-1 max-w-[74ch] text-sm text-[var(--muted)]">
        {L(
          lang,
          `${DIRECTORY_ORDER.length} organizações. ${list} têm previsões do modelo; as demais trazem eventos e resultados.`,
          `${DIRECTORY_ORDER.length} organizations. ${list} have the model’s predictions; the others have events and results.`,
          `${DIRECTORY_ORDER.length} organisations. ${list} ont les pronostics du modèle ; les autres ont événements et résultats.`,
          `${DIRECTORY_ORDER.length} organizaciones. ${list} tienen pronósticos del modelo; las demás traen eventos y resultados.`,
        )}
      </p>

      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-0 sm:gap-x-7">
        {DIRECTORY_ORDER.map((org) => {
          const coverage = orgCoverage(org) === 'archive' ? directoryLabel(org, lang) : null
          return (
            <li key={org.id} className="min-w-0">
              <Link
                to={orgPath(org)}
                className="inline-flex min-h-11 flex-wrap items-center gap-x-2 py-1 text-sm font-semibold underline underline-offset-4 hover:text-[var(--muted)]"
              >
                <span>{org.shortName}</span>
                {coverage ? <span className="text-xs font-normal text-[var(--muted)]">{coverage}</span> : null}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
