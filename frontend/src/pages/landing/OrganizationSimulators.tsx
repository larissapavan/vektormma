import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { ORGS, orgPath } from '../../shared/data/orgs'

export function OrganizationSimulators() {
  const { i18n: { language: lang } } = useTranslation()
  return (
    <nav aria-label={L(lang, 'Simuladores por organização', 'Simulators by organization', 'Simulateurs par organisation', 'Simuladores por organización')} className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm font-semibold text-[var(--muted)]">{L(lang, 'Simuladores', 'Simulators', 'Simulateurs', 'Simuladores')}</span>
      {[ORGS.ufc, ORGS.pfl, ORGS.one].map((org) => (
        <Link key={org.id} to={orgPath(org, 'predictor')} className="ghost-action inline-flex items-center gap-2 px-3">
          {org.shortName}<ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ))}
    </nav>
  )
}
