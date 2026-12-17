import { CalendarDays, Ellipsis, ListChecks, Users, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { hasSectionNav, isItemActive, NAV_I18N_KEYS, orgNav, type NavItem } from '../data/navItems'
import { useOrg } from '../hooks/useOrg'

const ICONS: Record<string, LucideIcon> = {
  Agenda: CalendarDays,
  Fighters: Users,
  Results: ListChecks,
}

const tabClass = (active: boolean) =>
  `flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-[13px] font-semibold ${
    active ? 'brand-mobile-tab-active text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
  }`

export function MobileTabBar() {
  const { t, i18n } = useTranslation()
  const { pathname } = useLocation()
  const org = useOrg()
  const [moreOpenAt, setMoreOpenAt] = useState<string | null>(null)
  // The sheet belongs to the page it was opened on, so following a link closes it.
  const moreOpen = moreOpenAt === pathname

  useEffect(() => {
    if (!moreOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpenAt(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [moreOpen])

  if (!hasSectionNav(pathname)) return null

  const { primary, more } = orgNav(org)
  const label = (item: NavItem) => t(NAV_I18N_KEYS[item.label] ?? item.label, item.label)
  const moreActive = !primary.some((item) => isItemActive(item, pathname)) && more.some((item) => isItemActive(item, pathname))
  const moreLabel = L(i18n.language, 'Mais', 'More', 'Plus', 'Más')

  return (
    <div className="lg:hidden">
      {moreOpen ? (
        <>
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => setMoreOpenAt(null)}
            className="fixed inset-0 z-40 cursor-default bg-[var(--modal-backdrop)]"
          />
          <div
            id="mobile-more-menu"
            className="fixed inset-x-3 bottom-[calc(var(--mobile-nav-height)+0.5rem)] z-40 mx-auto max-w-lg max-h-[70dvh] overflow-y-auto border-[1.5px] border-[var(--ink)] bg-[var(--panel)]"
          >
            <p className="border-b border-[var(--rule)] px-4 py-2 text-sm font-semibold text-[var(--muted)]">
              {moreLabel} · {org.shortName}
            </p>
            <ul className="divide-y divide-[var(--rule)]">
              {more.map((item) => {
                const active = isItemActive(item, pathname)
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => setMoreOpenAt(null)}
                      className={`flex min-h-12 items-center px-4 text-base font-semibold text-[var(--ink)] ${active ? 'underline decoration-[3px] underline-offset-4' : ''}`}
                    >
                      {label(item)}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      ) : null}

      <nav
        aria-label={L(i18n.language, 'Navegação principal', 'Main navigation', 'Navigation principale', 'Navegación principal')}
        className="mobile-section-nav fixed inset-x-0 bottom-0 z-40 border-t border-[var(--rule)] bg-[var(--panel)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex h-16 max-w-lg items-stretch gap-1 p-1.5">
          {primary.map((item) => {
            const Icon = ICONS[item.label] ?? Ellipsis
            const active = isItemActive(item, pathname)
            return (
              <NavLink key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className={tabClass(active)}>
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="max-w-full truncate text-center leading-tight">{label(item)}</span>
              </NavLink>
            )
          })}
          {more.length ? (
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls="mobile-more-menu"
              onClick={() => setMoreOpenAt(moreOpen ? null : pathname)}
              className={`${tabClass(moreActive || moreOpen)} cursor-pointer`}
            >
              <Ellipsis className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate text-center leading-tight">{moreLabel}</span>
            </button>
          ) : null}
        </div>
      </nav>
    </div>
  )
}
