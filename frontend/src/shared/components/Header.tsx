import {FormatSettings} from './FormatSettings'
import { ChevronDown, Menu, Moon, Search, Settings2, Sun, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L, splitLangPath } from '../../i18n/lang'
import { DIRECTORY_HASH, isLandingPath, LANDING_PATH, orgPath } from '../data/orgs'
import { isAboutPath, isItemActive, NAV_I18N_KEYS, orgNav, type NavItem } from '../data/navItems'
import { isInfoOnlyPath } from '../data/staticPages'
import { useOrg } from '../hooks/useOrg'
import { useTheme } from '../context/ThemeContext'
import { BrandMark } from './BrandMark'
import { FighterSearch } from './FighterSearch'
import { LanguageSwitcher } from './LanguageSwitcher'
import { SpoilerToggle } from './SpoilerToggle'
import { OrgSwitcher } from './OrgSwitcher'

const iconButton = 'h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--ink)] hover:bg-[var(--panel-hover)]'
const accountPath = '/predictor?membership=1#membership'

const navLinkClass = (active: boolean) =>
  `flex h-full min-h-11 shrink-0 items-center whitespace-nowrap text-[15px] text-[var(--ink)] underline-offset-[6px] hover:underline ${
    active ? 'font-bold underline decoration-2' : 'font-semibold decoration-2'
  }`

/** The entries that do not fit the main bar, in a small menu. It is remounted on every page change, which closes it. */
function MoreMenu({ items, pathname, label, active, itemLabel }: { items: NavItem[]; pathname: string; label: string; active: boolean; itemLabel: (item: NavItem) => string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative flex h-full items-center">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="header-more-menu"
        onClick={() => setOpen((current) => !current)}
        className={`${navLinkClass(active)} cursor-pointer gap-1`}
      >
        {label}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open ? (
        <ul id="header-more-menu" className="absolute left-0 top-full z-50 min-w-52 rounded-lg border border-[var(--rule)] bg-[var(--panel)] p-1 shadow-lg">
          {items.map((item) => {
            const current = isItemActive(item, pathname)
            return (
              <li key={item.to} className={item.label === 'Champions' || item.label === 'Game' ? 'mt-1 border-t border-[var(--rule)] pt-1' : undefined}>
                <NavLink
                  to={item.to}
                  aria-current={current ? 'page' : undefined}
                  className={`flex min-h-11 items-center rounded-md px-3 text-[15px] text-[var(--ink)] underline-offset-[6px] hover:bg-[var(--panel-hover)] ${
                    current ? 'font-bold underline decoration-2' : 'font-semibold'
                  }`}
                >
                  {itemLabel(item)}
                </NavLink>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

function HeaderSettings({ eventShortcut }: { eventShortcut: boolean }) {
  const { t, i18n: { language: lang } } = useTranslation()
  const { isLight, toggleTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = L(lang, 'Ajustes', 'Settings', 'Réglages', 'Ajustes')

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button ref={trigger} type="button" className={`${iconButton} inline-flex`} aria-label={label} title={label}
        aria-expanded={open} aria-controls="header-settings" onClick={() => setOpen(!open)}>
        <Menu className="h-5 w-5 lg:hidden" aria-hidden="true" />
        <Settings2 className="hidden h-5 w-5 lg:block" aria-hidden="true" />
      </button>
      {open ? (
        <div id="header-settings" className="absolute right-0 top-full z-50 max-h-[75vh] overflow-y-auto w-60 rounded-lg border border-[var(--rule)] bg-[var(--panel)] p-2 text-sm shadow-lg">
          <Link to={accountPath} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2 rounded-md px-2 hover:bg-[var(--panel-hover)] lg:hidden">
            <UserRound className="h-4 w-4" aria-hidden="true" />
            {L(lang, 'Conta', 'Account', 'Compte', 'Cuenta')}
          </Link>
          <div className="flex min-h-11 items-center justify-between px-2 lg:hidden">
            <span>{L(lang, 'Idioma', 'Language', 'Langue', 'Idioma')}</span>
            <LanguageSwitcher />
          </div>
          <FormatSettings lang={lang}/>
          <button type="button" onClick={toggleTheme} className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 text-left hover:bg-[var(--panel-hover)]">
            {isLight ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4" aria-hidden="true" />}
            {t('header.switchTheme', { theme: isLight ? t('header.themeDark') : t('header.themeLight') })}
          </button>
          {!eventShortcut ? <div className="flex min-h-11 items-center justify-between px-2">
            <span>{L(lang, 'Esconder spoilers', 'Hide spoilers', 'Masquer les résultats', 'Ocultar spoilers')}</span>
            <SpoilerToggle lang={lang} />
          </div> : null}
        </div>
      ) : null}
    </div>
  )
}

export function Header() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { pathname } = useLocation()
  const org = useOrg()
  const landing = isLandingPath(pathname)
  const isAbout = isAboutPath(pathname)
  const bare = landing || isAbout || isInfoOnlyPath(pathname)
  const { primary, more } = orgNav(org)
  const path = splitLangPath(pathname).path.replace(/\/$/, '')
  const eventRoute = orgPath(org, 'events')
  const eventShortcut = path === eventRoute || path.startsWith(`${eventRoute}/`) || path === '/results' || path.startsWith('/fighters/') || path === '/mma'
  const itemLabel = (item: NavItem) => t(NAV_I18N_KEYS[item.label] ?? item.label, item.label)
  const mainNavLabel = L(lang, 'Navegação principal', 'Main navigation', 'Navigation principale', 'Navegación principal')

  return (
    <header className="w-full shrink-0">
      <div className="flex h-14 w-full items-center justify-between gap-2 sm:h-[60px] sm:gap-5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3 xl:gap-6">
          <Link
            to={LANDING_PATH}
            aria-label={L(lang, 'Vektor MMA • Início', 'Vektor MMA home', 'Vektor MMA • Accueil', 'Vektor MMA • Inicio')}
            className="flex min-h-11 shrink-0 items-center gap-2 sm:gap-2.5"
          >
            <BrandMark className="h-6 w-6 sm:h-[30px] sm:w-[30px]" />
            <span className={`whitespace-nowrap font-display text-[22px] leading-none text-[var(--ink)] sm:text-[28px] ${bare ? '' : 'max-[359px]:hidden'}`}>
              <span className="font-black">Vektor</span> <span className="font-medium">MMA</span>
            </span>
          </Link>

          {bare ? (
            <nav aria-label={mainNavLabel} className="hidden min-w-0 md:block">
              <ul className="flex items-center gap-4 sm:gap-6">
                {/* On a phone the home page's own button leads to the directory, so the link waits for wider screens there. */}
                <li className={landing ? 'max-sm:hidden' : ''}>
                  {/* A plain link: from a text page it opens the home page at the directory; on the home page it jumps there. */}
                  <Link to={{ pathname: LANDING_PATH, hash: DIRECTORY_HASH }} className={navLinkClass(false)}>
                    {L(lang, 'Organizações', 'Organizations', 'Organisations', 'Organizaciones')}
                  </Link>
                </li>
                {landing ? (
                  <li className="hidden sm:list-item">
                    <NavLink to="/mma" className={navLinkClass(false)}>
                      {t('nav.agenda')}
                    </NavLink>
                  </li>
                ) : null}
                <li className="max-sm:hidden">
                  <NavLink to="/about" className={navLinkClass(isAbout)}>
                    {t('nav.about', 'About')}
                  </NavLink>
                </li>
              </ul>
            </nav>
          ) : (
            <>
              <OrgSwitcher className="min-w-0 shrink" />
              <nav aria-label={mainNavLabel} className="hidden h-full min-w-0 items-center gap-5 lg:flex">
                {primary.map((item) => {
                  const active = isItemActive(item, pathname)
                  return (
                    <NavLink key={item.to} to={item.to} aria-current={active ? 'page' : undefined} className={navLinkClass(active)}>
                      {itemLabel(item)}
                    </NavLink>
                  )
                })}
                {more.length ? (
                  <MoreMenu key={pathname} items={more} pathname={pathname} active={!primary.some((item) => isItemActive(item, pathname)) && more.some((item) => isItemActive(item, pathname))} label={L(lang, 'Mais', 'More', 'Plus', 'Más')} itemLabel={itemLabel} />
                ) : null}
              </nav>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {bare ? (
            <Link to="/mma?view=search" className={`${iconButton} inline-flex`} aria-label={L(lang, 'Buscar', 'Search', 'Rechercher', 'Buscar')}>
              <Search className="h-5 w-5" aria-hidden="true" />
            </Link>
          ) : <FighterSearch />}
          {eventShortcut ? <SpoilerToggle lang={lang} /> : null}
          <LanguageSwitcher className="hidden lg:block" />
          <Link to={accountPath} className={`${iconButton} hidden lg:inline-flex`}
            aria-label={L(lang, 'Conta', 'Account', 'Compte', 'Cuenta')} title={L(lang, 'Conta', 'Account', 'Compte', 'Cuenta')}>
            <UserRound className="h-5 w-5" aria-hidden="true" />
          </Link>
          <HeaderSettings key={pathname} eventShortcut={eventShortcut} />
        </div>
      </div>
    </header>
  )
}
