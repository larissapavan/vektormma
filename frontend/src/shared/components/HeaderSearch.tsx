import { ArrowUpRight, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { L } from '../../i18n/lang'
import { ORGS, orgPath } from '../data/orgs'
import { rememberQuery } from '../data/searchHistory'
import { findPerson, searchPeople, useDirectory } from '../data/unified'
import { normalizeFighterName } from '../hooks/useFighterImages'
import { getGyms, searchMmaLibrary } from '../services/api'
import type { MmaLibraryItem } from '../types/api'

export function HeaderSearch() {
  const { i18n: { language } } = useTranslation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [response, setResponse] = useState<{ query: string; items: MmaLibraryItem[]; failed: boolean }>()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const query = text.trim()
  const searchable = query.length >= 2
  const directory = useDirectory(open && searchable)
  const currentResponse = response?.query === query ? response : undefined
  const label = L(language, 'Busca rápida', 'Quick search', 'Recherche rapide', 'Búsqueda rápida')

  useEffect(() => {
    if (!open || !searchable) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void searchMmaLibrary({ q: query }, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) setResponse({ query, items, failed: false })
        })
        .catch(() => {
          if (!controller.signal.aborted) setResponse({ query, items: [], failed: true })
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, query, searchable])

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        setOpen(false)
        trigger.current?.focus()
        return
      }
      if (target?.matches('input, textarea, select') || target?.isContentEditable) return
      if ((event.key === '/' && !event.metaKey && !event.ctrlKey) ||
          (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey))) {
        event.preventDefault()
        if (!open) flushSync(() => setOpen(true))
        input.current?.focus()
      }
    }
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', shortcut)
    if (open) document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', shortcut)
      document.removeEventListener('pointerdown', outside)
    }
  }, [open])

  const [gyms,saveGyms]=useState<Awaited<ReturnType<typeof getGyms>>>()
  useEffect(()=>{if(open && searchable && !gyms)void getGyms().then(data=>saveGyms(Array.isArray(data)?data.filter(g=>typeof g?.name==='string'&&typeof g.slug==='string'):[])).catch(()=>saveGyms([]))},[open,searchable,gyms])
  const term = normalizeFighterName(query)
  const organizations = searchable && term ? Object.values(ORGS).filter((org) =>
    [org.name, org.shortName, org.id].some((name) => normalizeFighterName(name).includes(term)),
  ).map((org) => ({ path: orgPath(org), name: org.shortName, detail: org.name,
    type: L(language, 'Organização', 'Organization', 'Organisation', 'Organización') })) : []
  const fromApi = (currentResponse?.items ?? []).map((item) => {
    const person = item.kind === 'fighter' ? findPerson(directory, item.org, item.name) : undefined
    return {
      name: item.name, path: person ? '/fighters/' + person[0] : item.path,
      detail: ORGS[item.org as keyof typeof ORGS]?.shortName ?? item.org,
      type: item.kind === 'fighter'
        ? L(language, 'Lutador', 'Fighter', 'Combattant', 'Peleador')
        : L(language, 'Card', 'Event', 'Carte', 'Cartelera'),
    }
  })
  const localMatches = useMemo(() => open && searchable ? searchPeople(directory, query).slice(0, 4) : [],
    [directory, open, query, searchable])
  const localFighters = directory ? localMatches.map((slug) => {
    const person = directory[slug]
    return { path: '/fighters/' + slug, name: person.names.ufc ?? Object.values(person.names)[0] ?? slug,
      detail: Object.keys(person.names).map((org) => ORGS[org as keyof typeof ORGS]?.shortName ?? org).join(' · '),
      type: L(language, 'Lutador', 'Fighter', 'Combattant', 'Peleador') }
  }) : []
  const teams=term&&searchable?(gyms||[]).filter(g=>normalizeFighterName(g.name).includes(term)).slice(0,3).map(g=>({path:'/gyms/'+g.slug,name:g.name,detail:String(g.fighters_count),type:L(language,'Academia','Gym','Salle','Gimnasio')})):[]
  const results = [...organizations,...teams.filter(g=>normalizeFighterName(g.name)===term), ...fromApi.slice(0,4),...teams, ...localFighters,...fromApi.slice(4)]
  const visible = [...new Map(results.map((result) => [result.path, result])).values()].slice(0, 9)
  const searchPath = '/mma?' + new URLSearchParams({ view: 'search', q: query })

  function openFromTrigger() {
    if (open) {
      setOpen(false)
      return
    }
    // Focus within the tap so mobile browsers can open the keyboard.
    flushSync(() => setOpen(true))
    input.current?.focus()
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!searchable) return
    rememberQuery(query)
    setOpen(false)
    navigate(visible[0]?.path ?? searchPath)
  }

  function moveFocus(event: KeyboardEvent) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const links = Array.from(list.current?.querySelectorAll('a') ?? [])
    const focusable = input.current ? [input.current, ...links] : links
    const index = focusable.indexOf(document.activeElement as HTMLInputElement | HTMLAnchorElement)
    const next = focusable[index + (event.key === 'ArrowDown' ? 1 : -1)]
    if (index !== -1 && next) {
      event.preventDefault()
      next.focus()
    }
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        onClick={openFromTrigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? 'header-quick-search' : undefined}
        className="inline-flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-md px-2.5 text-sm text-[var(--ink)] hover:bg-[var(--panel-hover)]"
      >
        <Search className="size-5 shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline">{L(language, 'Buscar', 'Search', 'Rechercher', 'Buscar')}</span>
      </button>
      {open ? (
        <div id="header-quick-search" className="surface-card-elevated fixed! inset-x-2 top-2 z-50 max-h-[75dvh] overflow-auto p-2 sm:absolute! sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[26rem] max-w-[calc(100vw-1rem)]" onKeyDown={moveFocus}>
          <form role="search" aria-label={label} onSubmit={submit} className="soft-input flex items-center gap-2 rounded-sm px-2.5">
            <Search className="size-4 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            <input
              ref={input} type="search" value={text} maxLength={100} onChange={(event) => setText(event.target.value)}
              placeholder={L(language, 'Atleta, card, academia ou organização', 'Fighter, event, gym or promotion', 'Athlète, carte, salle ou organisation', 'Atleta, cartelera, gimnasio u organización')}
              aria-label={L(language, 'Buscar lutador, card ou organização', 'Find a fighter, event or organization', 'Chercher un combattant, une carte ou une organisation', 'Buscar peleador, cartelera u organización')}
              autoComplete="off" enterKeyHint="search"
              className="h-11 min-w-0 flex-1 bg-transparent text-base text-[var(--ink)] outline-none"
            />
            <button type="button" onClick={() => { setOpen(false); trigger.current?.focus() }}
              className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-[var(--panel-hover)]"
              aria-label={L(language, 'Fechar busca', 'Close search', 'Fermer la recherche', 'Cerrar la búsqueda')}>
              <X className="size-4" aria-hidden="true" />
            </button>
          </form>
          {searchable ? (
            <>
              {visible.length ? <ul ref={list} className="mt-2 divide-y divide-[var(--rule)]">
                {visible.map((result) => (
                  <li key={result.path}>
                    <Link to={result.path} onClick={() => { rememberQuery(query); setOpen(false) }}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-md px-3 py-2 hover:bg-[var(--panel-hover)] focus-visible:bg-[var(--panel-hover)]">
                      <span className="min-w-0">
                        <strong className="block break-words text-sm">{result.name}</strong>
                        <span className="block break-words text-xs text-[var(--muted)]">{result.type} · {result.detail}</span>
                      </span>
                      <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul> : <p role="status" className="px-3 py-3 text-sm text-[var(--muted)]">
                {!currentResponse ? L(language, 'Buscando…', 'Searching…', 'Recherche…', 'Buscando…')
                  : currentResponse.failed ? L(language, 'A busca está temporariamente indisponível.', 'Search is temporarily unavailable.', 'La recherche est temporairement indisponible.', 'La búsqueda no está disponible temporalmente.')
                    : L(language, 'Nenhum resultado encontrado.', 'No results found.', 'Aucun résultat trouvé.', 'No se encontraron resultados.')}
              </p>}
              <Link to={searchPath} onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center px-3 text-sm font-semibold underline underline-offset-4">
                {L(language, 'Ver busca completa', 'See full search', 'Voir la recherche complète', 'Ver búsqueda completa')}
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
