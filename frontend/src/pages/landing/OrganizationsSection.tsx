import {useWatch} from '../../shared/data/watch'
import {accents} from '../../shared/data/accents'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { DIRECTORY_ORDER, orgPath } from '../../shared/data/orgs'

export function OrganizationsSection() {
  const { i18n } = useTranslation()
  const {saved}=useWatch()
  const lang = i18n.language
  return (
    <section id="organizations-grid" className="scroll-mt-24 border-t border-[var(--rule)] pt-4 sm:pt-5" aria-labelledby="organizations-title">
      <h2 id="organizations-title" className="flex items-center gap-3 font-display text-2xl font-bold leading-tight before:h-6 before:w-1 before:bg-[var(--brand-action)]">
        {L(lang, 'Organizações', 'Organizations', 'Organisations', 'Organizaciones')}
      </h2>
      <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {[...DIRECTORY_ORDER].sort((a,b)=>Number(!!saved[b.id])-Number(!!saved[a.id])).map((org) => (
          <li key={org.id} className="min-w-0">
            <Link
              to={orgPath(org)}
              className="group flex h-full min-h-14 items-center gap-2 rounded-lg border border-[var(--rule)] bg-[var(--panel)] px-3 py-2 text-sm font-semibold transition-colors hover:border-[var(--ink)] hover:bg-[var(--panel-hover)]"
            >
              <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-sm" style={{backgroundColor:accents[org.id]}}/>
              <span>{org.shortName}</span>
              <ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)]" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
