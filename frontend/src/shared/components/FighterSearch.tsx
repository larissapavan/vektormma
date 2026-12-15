import {rememberQuery} from '../data/searchHistory'
import {findPerson,useDirectory,searchPeople} from '../data/unified'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Search, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { FighterAvatar } from './FighterAvatar'
import { searchFighters, type SearchableFighter } from '../data/searchFighters'
import { getFighterImageUrl, useFighterImages } from '../hooks/useFighterImages'
import { useFighterPicker, useFighters } from '../hooks/useFighters'
import { useOrg } from '../hooks/useOrg'
import { useOrgFighters } from '../hooks/useOrgData'
import { L, splitLangPath } from '../../i18n/lang'
import { orgPath } from '../data/orgs'
import { getDivisionName } from '../data/divisions'

function recordOf(fighter: SearchableFighter) {
  if (fighter.wins == null || fighter.losses == null) return null
  return `${fighter.wins}-${fighter.losses}${fighter.draws ? `-${fighter.draws}` : ''}`
}

/** Minimalist SaaS command-style fighter search. */
export function FighterSearch() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { i18n } = useTranslation()
  const org = useOrg()
  const isUfc = org.id === 'ufc'
  const { path } = splitLangPath(pathname)
  const simulator = path === '/predictor' || path === '/matchup-intelligence' || path.startsWith('/fight/')
  const { fighters: fullCatalog } = useFighters(isUfc && !simulator)
  const { fighters: picker } = useFighterPicker(isUfc && simulator)
  const ufcFighters = simulator ? picker : fullCatalog
  const { fighters: orgFighters } = useOrgFighters(isUfc ? null : org.id)
  const fighters: SearchableFighter[] = isUfc ? ufcFighters : orgFighters
  const { imageByName } = useFighterImages()
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === pathname
  const setOpen = (value: boolean | ((current: boolean) => boolean)) =>
    setOpenAt((current) => ((typeof value === 'function' ? value(current === pathname) : value) ? pathname : null))
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  const directory=useDirectory(open)
  const results = useMemo(() => {
    const local=searchFighters(fighters,text)
    if(!directory||!text.trim())return local
    const hits=new Set(searchPeople(directory,text,org.id).map(slug=>directory[slug].names[org.id]))
    return [...new Set([...local,...fighters.filter(f=>hits.has(f.name))])].slice(0,8)
  }, [fighters,text,directory,org.id])

  const close = useCallback(() => {
    setOpenAt(null)
    setText('')
    setActive(0)
  }, [])

  // "/" or Cmd+K opens the search box
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      if (((event.key === '/' && !event.metaKey && !event.ctrlKey) || ((event.metaKey || event.ctrlKey) && event.key === 'k')) && !typing) {
        event.preventDefault()
        setOpenAt(pathname)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pathname])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close()
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open, close])

  const pick = (fighter: SearchableFighter) => {
    rememberQuery(fighter.name)
    close()
    const match=findPerson(directory,org.id,fighter.name)
    if(match)return navigate('/fighters/'+match[0])
    navigate(`${orgPath(org, 'fighters')}?fighter=${encodeURIComponent(fighter.name)}`)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') close()
    else if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((current) => Math.min(current + 1, Math.max(results.length - 1, 0)))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((current) => Math.max(current - 1, 0))
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault()
      pick(results[active])
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          if (!open) setText('')
          setOpen(!open)
        }}
        className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-md px-2.5 text-[15px] text-[var(--ink)] hover:bg-[var(--panel-hover)]"
        aria-label={L(i18n.language, 'Buscar lutadores', 'Search fighters', 'Chercher des combattants', 'Buscar peleadores')}
        aria-expanded={open}
        title={L(i18n.language, 'Buscar lutadores (pressione / ou ⌘K)', 'Search fighters (press / or ⌘K)', 'Chercher des combattants (appuyez sur / ou ⌘K)', 'Buscar peleadores (presiona / o ⌘K)')}
      >
        <Search className="h-5 w-5" aria-hidden="true" />
        <span className="hidden xl:inline text-[15px] text-[var(--muted)]">
          {L(i18n.language, 'Buscar...', 'Search...', 'Chercher...', 'Buscar...')}
        </span>
        <kbd className="hidden xl:inline-block border border-[var(--rule)] px-1 text-[13px] text-[var(--muted)]">
          ⌘K
        </kbd>
      </button>

      {open ? (
        <div className="surface-card-elevated fixed! inset-x-2 top-2 z-50 sm:absolute! sm:inset-auto sm:right-0 sm:top-full sm:mt-2 w-auto sm:w-[26rem] max-w-[calc(100vw-1rem)] p-2 animate-in fade-in-0 zoom-in-95">
          <div className="soft-input flex items-center gap-2 rounded-sm px-2.5">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
            <input
              ref={inputRef}
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                setActive(0)
              }}
              onKeyDown={onKeyDown}
              placeholder={L(i18n.language, 'Buscar lutador por nome...', 'Find a fighter by name', 'Chercher un combattant par nom...', 'Buscar un peleador por nombre...')}
              aria-label={L(i18n.language, 'Buscar lutador por nome', 'Find a fighter by name', 'Chercher un combattant par nom', 'Buscar un peleador por nombre')}
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls="fighter-search-results"
              autoComplete="off"
              className="h-9 min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
            <button
              type="button"
              onClick={close}
              aria-label={L(i18n.language, 'Fechar busca', 'Close search', 'Fermer la recherche', 'Cerrar la búsqueda')}
              className="inline-flex h-7 w-7 items-center justify-center rounded-sm transition text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <Link to={`/mma?${new URLSearchParams({ view: 'search', q: text.trim() })}`} onClick={close}
            className="inline-flex min-h-11 items-center px-2.5 text-sm font-semibold underline underline-offset-4">
            {L(i18n.language, 'Buscar em todas as organizações', 'Search all promotions', 'Chercher dans toutes les organisations', 'Buscar en todas las organizaciones')}
          </Link>

          {text.trim() ? (
            results.length > 0 ? (
              <ul id="fighter-search-results" role="listbox" className="mt-2 max-h-72 overflow-y-auto space-y-1">
                {results.map((fighter, index) => (
                  <li key={fighter.name} role="option" aria-selected={index === active}>
                    <button
                      type="button"
                      onClick={() => pick(fighter)}
                      onMouseEnter={() => setActive(index)}
                      className={`flex w-full items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-left transition cursor-pointer ${
                        index === active
                          ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)] font-medium shadow-xs'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      <FighterAvatar
                        name={fighter.name}
                        imageUrl={getFighterImageUrl(fighter.name, imageByName, fighter.image_url)}
                        className="h-9 w-8 rounded-sm"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{fighter.name}</span>
                        <span className="block truncate text-xs text-[var(--text-muted)]">
                          {[
                            recordOf(fighter),
                            fighter.division ? getDivisionName(fighter.division, i18n.language) : fighter.division,
                            fighter.nickname ? `“${fighter.nickname}”` : null
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 px-2 py-3 text-center text-xs text-[var(--text-muted)]">
                {L(i18n.language, `Nenhum atleta encontrado para “${text.trim()}”.`, `No fighter matches “${text.trim()}”.`, `Aucun athlète trouvé pour « ${text.trim()} ».`, `Ningún peleador coincide con “${text.trim()}”.`)}
              </p>
            )
          ) : (
            <p className="mt-2 px-2 py-3 text-center text-xs text-[var(--text-muted)]">
              {L(i18n.language, 'Digite o nome do lutador...', 'Start typing a fighter name...', 'Tapez le nom du combattant...', 'Escribe el nombre de un peleador...')}
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
