import {Preferences} from '../shared/components/Preferences'
import {AlertSwitch} from "../shared/components/MatchAlerts"
import {recentQueries,rememberQuery,clearQueries} from '../shared/data/searchHistory'
import {findPerson,searchPeople,useDirectory} from '../shared/data/unified'
import {preferredDate,useFormats} from '../shared/data/measurements'
import { RecentVisits, Countdown, Changes } from '../shared/components/Personal'
import { Follow, Notices } from '../shared/components/Watch'
import { follows, useWatch } from '../shared/data/watch'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BarChart3, Bookmark, CalendarDays, Download, ExternalLink, MapPin, Search } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { track } from '@vercel/analytics'
import { mmaAccountPath } from '../shared/data/mmaReturn'
import { deviceFavorites, favoritesKey } from '../shared/data/mmaFavorites'
import { useTranslation } from 'react-i18next'

import { L, localeTag, uiLang } from '../i18n/lang'
import { agendaDayInZone, agendaNationalityId, saveAgendaDates, saveAgendaNationality } from '../shared/data/agenda'
import { isTimeZone, scheduleDay, scheduledStart, scheduleTimeZone, venueTime } from '../shared/data/eventTime'
import { CardSchedule, EventTimeZoneSelect } from '../shared/components/EventCardInfo'
import { translateHometown } from '../shared/data/fightLabels'
import { useSpoilers } from '../shared/hooks/useSpoilers'
import { ORGS, type OrgId } from '../shared/data/orgs'
import { normalizeFighterName } from '../shared/hooks/useFighterImages'
import { useEventDay } from '../shared/hooks/useOrgData'
import {
  acknowledgeMmaFavoriteAlerts, downloadMmaAgenda, getMembershipAccount, getMmaAgenda, getMmaFavoriteAlerts, getMmaFavorites, getMmaNationalities,
  saveMmaFavorite, searchMmaLibrary,
} from '../shared/services/api'
import type { MmaAgendaEvent, MmaFavoriteAlert, MmaLibraryItem } from '../shared/types/api'

import { MmaResearch } from './event/MmaResearch'
import { WeekendPage } from './landing/WeekendSummary'

const agendaFiltersKey = 'vektor:agenda-filters-open'
const input = 'min-h-11 min-w-0 rounded-md border border-[var(--rule)] bg-[var(--panel)] px-3 text-sm'
const panel = 'rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)]'
const action = 'ghost-action inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm'
const cardAction = 'inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-medium text-[var(--muted)] hover:bg-[var(--panel-hover)] hover:text-[var(--ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2'
const markets = 'AE AR AT AU BE BR CA CH CL CN CO CZ DE DK ES FI FR GB HR IE IN IT JP KR MX NL NO NZ PH PL PT QA RU SA SE SG SK TH US ZA'.split(' ')
const orgName = (id: string) => ORGS[id as OrgId]?.shortName ?? id
const itemKey = (item: MmaLibraryItem) => JSON.stringify([item.kind, item.org, item.id])
const sameFavorite = (first: MmaLibraryItem, second: MmaLibraryItem) =>
  first.org === second.org && first.kind === second.kind &&
  (first.id === second.id || first.kind === 'event' && first.path === second.path)
const eventItem = (event: MmaAgendaEvent): MmaLibraryItem => ({ ...event, kind: 'event' })

function matchFavorite(event: MmaAgendaEvent, favorite: MmaLibraryItem) {
  return favorite.org === event.org && (favorite.kind === 'event' ? sameFavorite(eventItem(event), favorite)
    : event.fighters?.some((name) => normalizeFighterName(name) === normalizeFighterName(favorite.name)))
}

export function MmaLibrary() {
  const [params] = useSearchParams()
  const view = params.get('view')
  if (view === 'research') return <MmaResearch />
  if (view === 'weekend') return <WeekendPage />
  return <MmaBrowse />
}

function MmaBrowse() {
  const { i18n: { language: lang } } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { hash } = useLocation()
  const nationalitySelect = useRef<HTMLSelectElement>(null)
  const agendaState = { mmaQuery: params.toString() }
  const accountPath = mmaAccountPath(agendaState.mmaQuery)
  const section = params.get('view')
  const view = section === 'search' || section === 'favorites' ? section : 'agenda'
  const q = params.get('q')?.slice(0, 100) ?? ''
  const org = params.get('org') ?? ''
  const country = params.get('country') ?? ''
  const nationalityParam = params.get('nationality')?.toUpperCase() ?? ''
  const nationality = /^[A-Z]{2}$/.test(nationalityParam) ? nationalityParam : ''
  useEffect(() => {
    if (view === 'agenda' && hash === `#${agendaNationalityId}`) {
      nationalitySelect.current?.focus({ preventScroll: true })
    }
  }, [hash, view])
  const [filtersOpen, setFiltersOpen] = useState(() => {
    try {
      return localStorage.getItem(agendaFiltersKey) === '1'
    } catch {
      return false
    }
  })
  const [availableNationalities, setAvailableNationalities] = useState<string[]>([])
  useEffect(() => {
    if (view !== 'agenda') return
    const controller = new AbortController()
    void getMmaNationalities(controller.signal).then((codes) => {
      if (!controller.signal.aborted && Array.isArray(codes)) setAvailableNationalities(codes)
    }).catch(() => {})
    return () => controller.abort()
  }, [view])
  const start = params.get('start') ?? ''
  const end = params.get('end') ?? ''
  const kind = params.get('kind') ?? ''
  const upcoming = params.get('period') !== 'past'
  const onlyFavorites = view === 'agenda' && upcoming && params.get('favorites') === '1'
  const day = useEventDay()
  const agendaDay = view === 'favorites' || (view === 'agenda' && upcoming) ? day : null
  const [savedMarket, setSavedMarket] = useState(() => localStorage.getItem('vektor:watch-market'))
  const market = savedMarket ?? (uiLang(lang) === 'pt' ? 'BR' : '')
  const [recent,setRecent]=useState(recentQueries)
  const [suggestion,setSuggestion]=useState('')
  const [draft, setDraft] = useState({ query: q, text: q })
  const text = draft.query === q ? draft.text : q
  const [page, setPage] = useState(0)
  const { current: formats } = useFormats()
  const timeZone = isTimeZone(formats.eventTimeZone) ? formats.eventTimeZone : venueTime
  const {saved: watching, matched} = useWatch()
  useEffect(()=>{
    if(view!=='search')return
    const timer=setTimeout(()=>setSuggestion(text.trim()),200)
    return ()=>clearTimeout(timer)
  },[text,view])
  const [favorites, setFavorites] = useState(deviceFavorites)
  const [account, setAccount] = useState<{ email: string | null; premium: boolean } | null>(null)
  const [favoritesReady, setFavoritesReady] = useState(false)
  const [favoriteBusy, setFavoriteBusy] = useState(false)
  const hideSpoilers = useSpoilers()
  const [alerts, setAlerts] = useState<MmaFavoriteAlert[]>([])
  const [alertsBusy, setAlertsBusy] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState('')
  const [loaded, setLoaded] = useState<{
    filter: string; events: MmaAgendaEvent[]; total: number; items: MmaLibraryItem[]; error: boolean
  } | null>(null)

  const size = view === 'favorites' ? 200 : 24
  const filter = JSON.stringify({ view, q, org, country, nationality, start, end, kind, upcoming, market, timeZone, page: onlyFavorites ? 0 : page, onlyFavorites, agendaDay })
  const invalidDates = Boolean(start && end && start > end)

  useEffect(() => {
    let current = true
    void getMembershipAccount().then(async (member) => {
      const items = member.email ? await getMmaFavorites() : deviceFavorites()
      if (current) {
        setAccount(member)
        setFavorites(items)
        setFavoritesReady(true)
      }
    }).catch(() => {
      if (current) {
        setFavoritesReady(true)
        setProblem(L(lang, 'Não foi possível sincronizar seus favoritos.', 'Could not sync favorites.', 'Impossible de synchroniser vos favoris.', 'No se pudieron sincronizar los favoritos.'))
      }
    })
    return () => { current = false }
  }, [lang])

  const requestPage = onlyFavorites ? 0 : page
  useEffect(() => {
    if (view === 'search' && q.trim().length < 2 || view === 'agenda' && invalidDates) return
    const controller = new AbortController()
    const load = async () => {
      try {
        if (view === 'search') {
          const items = await searchMmaLibrary({ q, ...(org && { org }), ...(kind && { kind }) }, controller.signal)
          if (!controller.signal.aborted) {
            setLoaded({ filter, items, events: [], total: 0, error: false })
            if (import.meta.env.PROD && !items.length) track('MMA search no results', { kind: kind || 'all', org: org || 'all' })
          }
        } else {
          const response = view === 'favorites' ? await getMmaAgenda({ upcoming: true, limit: size, time_zone: timeZone, ...(market && { market }) }, controller.signal)
            : await getMmaAgenda({
              upcoming, limit: onlyFavorites ? 200 : size, offset: requestPage * size, time_zone: timeZone, ...(q && { q }), ...(org && { org }),
              ...(country && { country }), ...(nationality && { nationality }), ...(start && { start }), ...(end && { end }), ...(market && { market }),
            }, controller.signal)
          if (onlyFavorites || view === 'favorites') {
            const agendaFilters = view === 'favorites' ? { upcoming: true, limit: 200, time_zone: timeZone, ...(market && { market }) } : { upcoming: true, limit: 200, time_zone: timeZone, ...(q && { q }), ...(org && { org }), ...(country && { country }), ...(nationality && { nationality }),
              ...(start && { start }), ...(end && { end }), ...(market && { market }) }
            for (let offset = 200; offset < response.total; offset += 200) {
              const next = await getMmaAgenda({ ...agendaFilters, offset }, controller.signal)
              response.events.push(...next.events)
            }
          }
          if (!controller.signal.aborted) setLoaded({ ...response, filter, items: [], error: false })
        }
      } catch {
        if (!controller.signal.aborted) setLoaded({ filter, events: [], total: 0, items: [], error: true })
      }
    }
    void load()
    return () => controller.abort()
  }, [filter, view, q, org, kind, upcoming, country, nationality, start, end, market, timeZone, invalidDates, requestPage, size, onlyFavorites, loadAttempt])

  useEffect(() => {
    if (view !== 'favorites' || !account?.email) return
    let current = true
    const refresh = () => {
      void getMmaFavoriteAlerts().then((changes) => {
        if (current) setAlerts(changes)
      }).catch(() => {
        if (current) setProblem(L(lang, 'Não foi possível atualizar os avisos.', 'Could not refresh alerts.', 'Impossible d’actualiser les alertes.', 'No se pudieron actualizar los avisos.'))
      })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => { current = false; window.removeEventListener('focus', refresh) }
  }, [view, account?.email, favorites, lang])

  async function clearAlerts() {
    setAlertsBusy(true)
    setProblem('')
    try {
      await acknowledgeMmaFavoriteAlerts()
      setAlerts([])
    } catch {
      setProblem(L(lang, 'Não foi possível marcar os avisos como lidos.', 'Could not mark alerts as read.', 'Impossible de marquer les alertes comme lues.', 'No se pudieron marcar los avisos como leídos.'))
    } finally {
      setAlertsBusy(false)
    }
  }

  function change(values: Record<string, string>) {
    setPage(0)
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (key === 'nationality') saveAgendaNationality(value)
      if (value) next.set(key, value)
      else next.delete(key)
    }
    if (view === 'agenda' && ('start' in values || 'end' in values)) saveAgendaDates(next)
    setParams(next)
  }

  function search(event: FormEvent) {
    event.preventDefault()
    if(view==='search'){rememberQuery(text);setRecent(recentQueries())}
    change({ q: text.trim() })
  }

  async function toggle(item: MmaLibraryItem) {
    const saved = favorites.find((favorite) => sameFavorite(favorite, item))
    const next = saved ? favorites.filter((favorite) => !sameFavorite(favorite, item)) : [...favorites, item]
    setFavoriteBusy(true)
    setProblem('')
    try {
      if (account?.email) await saveMmaFavorite(saved ?? item, !saved)
      else localStorage.setItem(favoritesKey, JSON.stringify(next))
      setFavorites(next)
      if (!saved && import.meta.env.PROD) track('MMA favorite saved', { kind: item.kind, org: item.org })
      if (onlyFavorites) setPage(0)
    } catch {
      setProblem(L(lang, 'Não foi possível atualizar o favorito.', 'Could not update the favorite.', 'Impossible de modifier le favori.', 'No se pudo actualizar el favorito.'))
    } finally {
      setFavoriteBusy(false)
    }
  }

  async function exportAgenda() {
    setExporting(true)
    setProblem('')
    try {
      await downloadMmaAgenda({ upcoming, time_zone: timeZone, ...(q && { q }), ...(org && { org }), ...(country && { country }), ...(nationality && { nationality }), ...(start && { start }), ...(end && { end }) })
      if (import.meta.env.PROD) track('MMA agenda exported')
    } catch {
      setProblem(L(lang, 'Não foi possível exportar a agenda.', 'Could not export the schedule.', 'Impossible d’exporter le calendrier.', 'No se pudo exportar el calendario.'))
    } finally {
      setExporting(false)
    }
  }

  const data = loaded?.filter === filter ? loaded : null
  const countries = new Intl.DisplayNames([localeTag(lang)], { type: 'region' })
  const countryOptions = [...markets].sort((a, b) => (countries.of(a) ?? a).localeCompare(countries.of(b) ?? b, localeTag(lang)))
  const nationalityOptions = [...new Set([...(availableNationalities.length ? availableNationalities : markets), ...(nationality ? [nationality] : [])])]
    .sort((a, b) => (countries.of(a) ?? a).localeCompare(countries.of(b) ?? b, localeTag(lang)))
  const searchTooShort = view === 'search' && q.trim().length < 2
  const directory=useDirectory(view==='search'&&(!searchTooShort||suggestion.length>=2))
  const suggestions=view==='search'&&kind!=='event'&&suggestion.length>=2&&suggestion!==q&&text.trim()===suggestion ?searchPeople(directory,suggestion,org).slice(0,4):[]
  const organizations=view==='search'&&!kind&&!org&&normalizeFighterName(text).length>=2?Object.values(ORGS).filter(o=>normalizeFighterName(o.name+' '+o.shortName).includes(normalizeFighterName(text))):[]
  const commonHits=new Set<string>()
  const items=(data?.items??[]).filter(item=>{
    if(item.kind!=='fighter')return true
    const match=findPerson(directory,item.org,item.name)
    if(!match)return true
    if(commonHits.has(match[0]))return false
    commonHits.add(match[0])
    return true
  })
  const extra=view==='search'&&!searchTooShort&&kind!=='event'?searchPeople(directory,q,org).filter(slug=>!commonHits.has(slug)):[]
  const upcomingFavoriteEvents = view === 'favorites'
    ? data?.events.filter((event) => follows(matched,event.org,event.fighters ?? []) || favorites.some((favorite) => matchFavorite(event, favorite))) ?? []
    : []
  const agendaFavorites = onlyFavorites ? data?.events.filter((event) => follows(matched,event.org,event.fighters ?? []) || favorites.some((favorite) => matchFavorite(event, favorite))) ?? [] : []
  const agendaEvents = onlyFavorites ? agendaFavorites.slice(page * size, (page + 1) * size) : data?.events ?? []
  const agendaTotal = onlyFavorites ? agendaFavorites.length : data?.total ?? 0

  function favoriteButton(item: MmaLibraryItem, compact = false) {
    const saved = favorites.some((favorite) => sameFavorite(favorite, item))
    return (
      <button type="button" className={compact ? `${cardAction} w-11 justify-center` : action} disabled={!favoritesReady || favoriteBusy} aria-pressed={saved}
        aria-label={`${saved ? L(lang, 'Remover dos favoritos', 'Remove from favorites', 'Retirer des favoris', 'Quitar de favoritos') : L(lang, 'Salvar favorito', 'Save favorite', 'Ajouter aux favoris', 'Guardar favorito')} · ${item.name}`}
        onClick={() => void toggle(item)}>
        <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
    )
  }

  function eventsList(events: MmaAgendaEvent[]) {
    const next = events.find((event) => {
      const start = scheduledStart(event.starts_at)
      const zone = scheduleTimeZone(timeZone, event.venue_time_zone)
      return event.upcoming && (start ? start.getTime() > Date.now() : event.date && event.date >= agendaDayInZone(new Date(), zone))
    })
    const groups = new Map<string, MmaAgendaEvent[]>()
    for (const event of events) {
      const zone = scheduleTimeZone(timeZone, event.venue_time_zone)
      const key = scheduleDay(event.date, event.starts_at, zone) ?? ''
      const group = groups.get(key)
      if (group) group.push(event)
      else groups.set(key, [event])
    }
    const days = [...groups.keys()].filter(Boolean).sort()
    if (!events[0]?.upcoming) days.reverse()
    if (groups.has('')) days.push('')
    return (
      <div className="space-y-4 border-l-2 border-[var(--rule)] pl-3">
        {days.map((day) => (
          <section key={day} className={panel+" relative before:absolute before:-left-[19px] before:top-4 before:size-2.5 before:rounded-full before:bg-[var(--ink)]"}>
            <h3 className="border-b border-[var(--rule)] bg-[var(--panel-hover)] px-3 py-2 text-base font-bold first-letter:uppercase sm:px-5">
              {day ? <time dateTime={day}>{preferredDate(localeTag(lang), {timeZone:'UTC',dateStyle:'full'}).format(new Date(day+'T00:00:00Z'))}</time>
                : L(lang, 'Data a confirmar', 'Date TBD', 'Date à confirmer', 'Fecha por confirmar')}
            </h3>
            <ul className="divide-y divide-[var(--rule)]">
            {groups.get(day)?.map((event) => (
          <li key={`${event.org}:${event.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5 sm:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)_auto]">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-[var(--muted)]">
                {event.promotion_label ?? orgName(event.org)}
                {event.starts_at || event.upcoming ? <span className="ml-2 text-[var(--ink)]">
                  <CardSchedule date={event.date} startsAt={event.starts_at} venueZone={event.venue_time_zone} lang={lang} showTime showDate={false} />
                </span> : null}
              </p>
              <Link to={event.path} state={agendaState}
                {...(event.path.startsWith('https://') && { target: '_blank', rel: 'noopener noreferrer' })}
                className="block break-words font-bold leading-snug hover:underline">{event.name}</Link>
              {event.matching_bouts?.length ? (
                <ul className="space-y-1 py-1 text-sm">
                  {event.matching_bouts.map((bout, index) => (
                    <li key={index} className="break-words">
                      {bout.matching.includes(bout.fighter_1) ? <strong>{bout.fighter_1}</strong> : bout.fighter_1}
                      {' × '}
                      {bout.matching.includes(bout.fighter_2) ? <strong>{bout.fighter_2}</strong> : bout.fighter_2}
                      {bout.discipline ? <span className="text-[var(--muted)]"> · {bout.discipline}</span> : null}
                      {!event.upcoming && !hideSpoilers ? <span className="block text-[var(--muted)]">
                        {bout.winner ? <>{L(lang, 'Vitória de', 'Winner', 'Victoire de', 'Victoria de')} {bout.winner}</>
                          : bout.outcome === 'draw' ? L(lang, 'Empate', 'Draw', 'Match nul', 'Empate')
                            : L(lang, 'Sem resultado oficial', 'No contest', 'Sans décision', 'Sin decisión')}
                      </span> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {event===next && <Countdown start={event.starts_at || event.date || ""}/>}
              <Changes org={event.org} name={event.name} date={event.date}/>
              {event.location ? (
                <p className="flex items-baseline gap-1.5 break-words text-sm text-[var(--muted)]">
                  <MapPin size={14} className="shrink-0 self-center" aria-hidden="true" />
                  <span className="min-w-0">{translateHometown(event.location.replace(/\s+,/g, ','), lang)}</span>
                </p>
              ) : null}
            </div>
            <div className="col-start-2 row-start-1 lg:col-start-3">{favoriteButton(eventItem(event), true)}</div>
              <div className="col-span-2 flex flex-wrap items-center gap-x-1 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:justify-end">
                {event.broadcast_url ? (
                  <a href={event.broadcast_url} target="_blank" rel="noreferrer" className={`${cardAction} bg-[var(--panel-hover)] font-semibold text-[var(--ink)]`}>
                    {L(lang, 'Onde assistir', 'Where to watch', 'Où regarder', 'Dónde ver')}
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                ) : null}
                {event.source_url ? (
                  <a href={event.source_url} target="_blank" rel="noreferrer" className={cardAction}
                    aria-label={L(lang, 'Fonte do card', 'Card source', 'Source de la carte', 'Fuente de la cartelera')}>
                    {L(lang, 'Fonte', 'Source', 'Source', 'Fuente')}
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                ) : null}
              </div>
          </li>
            ))}
            </ul>
          </section>
        ))}
      </div>
    )
  }

  function itemsList(items: MmaLibraryItem[]) {
    return (
      <ul className={`${panel} divide-y divide-[var(--rule)]`}>
        {items.map((item) => (
          <li key={itemKey(item)} className="flex items-center justify-between gap-3 p-3 sm:px-5">
            <div className="min-w-0">
              <Link to={item.path} state={agendaState} className="break-words font-bold hover:underline">{item.name}</Link>
              <p className="text-sm text-[var(--muted)]">
                {orgName(item.org)} · {item.kind === 'fighter' ? L(lang, 'Lutador', 'Fighter', 'Combattant', 'Peleador') : L(lang, 'Evento', 'Event', 'Événement', 'Evento')}
                {item.date ? ` · ${item.date}` : ''}
              </p>
            </div>
            {favoriteButton(item)}
          </li>
        ))}
      </ul>
    )
  }

  const alertLabels = {
    result: L(lang, 'Resultado publicado', 'Results available', 'Résultats publiés', 'Resultados publicados'),
    removed: L(lang, 'Saiu da agenda', 'Removed from schedule', 'Retiré du calendrier', 'Retirado del calendario'),
    rescheduled: L(lang, 'Data ou horário alterado', 'Date or time changed', 'Date ou heure modifiée', 'Fecha u hora modificada'),
    card_changed: L(lang, 'Card atualizado', 'Card updated', 'Carte mise à jour', 'Cartelera actualizada'),
    fight_added: L(lang, 'Nova luta anunciada', 'New fight announced', 'Nouveau combat annoncé', 'Nueva pelea anunciada'),
    fight_removed: L(lang, 'Luta retirada do card', 'Fight removed from card', 'Combat retiré de la carte', 'Pelea retirada de la cartelera'),
    opponent_changed: L(lang, 'Mudança de adversário', 'Opponent changed', 'Changement d’adversaire', 'Cambio de rival'),
    announced: L(lang, 'Novo card na agenda', 'New card on the schedule', 'Nouvelle carte au calendrier', 'Nueva cartelera en el calendario'),
  }
  const sections = [
    { id: 'agenda', label: L(lang, 'Agenda', 'Schedule', 'Calendrier', 'Calendario'), icon: CalendarDays },
    { id: 'search', label: L(lang, 'Buscar lutadores e eventos', 'Find fighters and events', 'Trouver des combattants et événements', 'Buscar peleadores y eventos'), icon: Search },
    { id: 'research', label: L(lang, 'Pesquisa histórica', 'Historical research', 'Recherche historique', 'Investigación histórica'), icon: BarChart3 },
    { id: 'favorites', label: L(lang, 'Favoritos', 'Favorites', 'Favoris', 'Favoritos'), icon: Bookmark },
  ]
  const searchForm = (
    <form onSubmit={search} role="search" className="flex flex-wrap gap-2">
      <input key={q} value={text} onChange={(event) => setDraft({ query: q, text: event.target.value })} maxLength={100}
        placeholder={view === 'search' ? L(lang, 'Nome do lutador ou evento', 'Fighter or event name', 'Nom du combattant ou de l’événement', 'Nombre del peleador o evento')
          : L(lang, 'Buscar no calendário', 'Search the schedule', 'Chercher dans le calendrier', 'Buscar en el calendario')}
        aria-label={L(lang, 'Termo de busca', 'Search term', 'Terme de recherche', 'Término de búsqueda')} className={`${input} flex-1`} />
      <button type="submit" className={action}><Search size={16} aria-hidden="true" />{L(lang, 'Buscar', 'Search', 'Rechercher', 'Buscar')}</button>
    </form>
  )
  const activeFilters = [
    ['org', org ? orgName(org) : ''],
    ['period', upcoming ? '' : L(lang, 'Resultados', 'Results', 'Résultats', 'Resultados')],
    ['country', country ? countries.of(country) ?? country : ''],
    ['nationality', nationality ? L(lang, 'Atletas de', 'Athletes from', 'Athlètes de', 'Atletas de') + ' ' + (countries.of(nationality) ?? nationality) : ''],
    ['start', start ? `${L(lang, 'De', 'From', 'Du', 'Desde')} ${start}` : ''],
    ['end', end ? `${L(lang, 'Até', 'Through', 'Au', 'Hasta')} ${end}` : ''],
    ['q', q],
    ['favorites', onlyFavorites ? L(lang, 'Meus favoritos', 'My favorites', 'Mes favoris', 'Mis favoritos') : ''],
  ].filter(([, label]) => label)
  const advancedCount = activeFilters.filter(([key]) => ['country', 'start', 'end', 'favorites'].includes(key)).length
  const viewingCountry = (
    <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
      <span>{L(lang, 'País da transmissão', 'Broadcast country', 'Pays de diffusion', 'País de emisión')}</span>
      <select value={market} onChange={(event) => {
        const next = event.target.value
        setSavedMarket(next)
        localStorage.setItem('vektor:watch-market', next)
      }} className={input}>
        <option value="">{L(lang, 'Selecionar país', 'Select country', 'Sélectionner un pays', 'Elegir país')}</option>
        {countryOptions.map((code) => <option key={code} value={code}>{countries.of(code)}</option>)}
      </select>
    </label>
  )
  const alertEvents = new Map<string, { event: MmaFavoriteAlert['event']; kinds: Set<MmaFavoriteAlert['kind']> }>()
  for (const { event, kind } of account?.email ? alerts : []) {
    const entry = alertEvents.get(event.path) ?? { event, kinds: new Set() }
    entry.kinds.add(kind)
    alertEvents.set(event.path, entry)
  }
  const changedEvents = [...alertEvents.values()].sort((a, b) =>
    Number(b.kinds.has('result')) - Number(a.kinds.has('result')) ||
    (b.event.date ?? '').localeCompare(a.event.date ?? ''),
  )
  const savedEvents = favorites.filter((favorite) => favorite.kind === 'event').sort((a, b) =>
    Number(alertEvents.has(b.path)) - Number(alertEvents.has(a.path)),
  )
  const followedFighters = favorites.filter((favorite) => favorite.kind === 'fighter')
  return (
    <section aria-labelledby="mma-library-heading" className="space-y-4">
      <Notices/>
      <AlertSwitch lang={lang}/>
      <header>
        <h1 id="mma-library-heading" className="text-4xl font-bold">{L(lang, 'Central de MMA', 'MMA hub', 'Centre MMA', 'Central de MMA')}</h1>
      </header>
      <nav aria-label={L(lang, 'Central de MMA', 'MMA hub', 'Centre MMA', 'Central de MMA')} className="flex flex-wrap gap-2">
        {sections.map(({ id, label, icon: Icon }) => (
          <Link key={id} to={id === 'agenda' ? '/mma' : `/mma?view=${id}`}
            aria-current={view === id ? 'page' : undefined} onClick={() => { setPage(0); setDraft({ query: '', text: '' }) }}
            className={`inline-flex min-h-11 items-center gap-2 rounded-md border border-[var(--rule)] px-3 text-sm font-semibold ${view === id ? 'bg-[var(--panel-hover)]' : 'bg-[var(--panel)]'}`}>
            <Icon size={17} aria-hidden="true" />{label}
          </Link>
        ))}
        <Link className={action} to="/calendar">{L(lang,"Calendário mensal","Monthly calendar","Calendrier mensuel","Calendario mensual")}</Link>
        <Link className={action} to="/movements">{L(lang,'Movimentações','Roster and fight updates','Mouvements et combats','Movimientos')} ↗</Link>
      </nav>
      <Preferences/>

      {view !== 'favorites' ? (
        <div className={`${panel} space-y-3 p-3 sm:p-4`}>
          {view === 'search' ? searchForm : null}
          {view==='search'&&!text.trim()&&recent.length>0&&<div className="flex flex-wrap items-center gap-2 text-sm">
          <b>{L(lang,'Buscas recentes','Recent searches','Recherches récentes','Búsquedas recientes')}</b>
          {recent.map(term=><button key={term} className={action+' max-w-full break-all'} onClick={()=>{setDraft({query:term,text:term});change({q:term})}}>{term}</button>)}
          <button className="min-h-11 underline" onClick={()=>{clearQueries();setRecent([])}}>{L(lang,'Limpar','Clear','Effacer','Borrar')}</button></div>}
          {directory&&suggestions.length>0&&<ul className="divide-y divide-[var(--rule)]">{suggestions.map(id=>{
            const profile=directory[id]
            return <li key={id}><Link onClick={()=>rememberQuery(text)} className="flex min-h-11 flex-wrap items-center gap-2 text-sm" to={'/fighters/'+id}><b>{profile.names.ufc??Object.values(profile.names)[0]}</b>{Object.keys(profile.names).map(orgName).join(' · ')}</Link></li>
          })}</ul>}
          <div className="library-fields">
            <label>{L(lang, 'Organização', 'Organization', 'Organisation', 'Organización')}
              <select value={org} onChange={(event) => change({ org: event.target.value })} className={input}>
              <option value="">{L(lang, 'Todas as organizações', 'All organizations', 'Toutes les organisations', 'Todas las organizaciones')}</option>
              {Object.values(ORGS).map((organization) => <option key={organization.id} value={organization.id}>{organization.shortName}</option>)}
            </select></label>
            {view === 'search' ? (
              <label>{L(lang, 'Tipo de resultado', 'Result type', 'Type de résultat', 'Tipo de resultado')}
              <select value={kind} onChange={(event) => change({ kind: event.target.value })} className={input}>
                <option value="">{L(lang, 'Lutadores e eventos', 'Fighters and events', 'Combattants et événements', 'Peleadores y eventos')}</option>
                <option value="fighter">{L(lang, 'Lutadores', 'Fighters', 'Combattants', 'Peleadores')}</option>
                <option value="event">{L(lang, 'Eventos', 'Events', 'Événements', 'Eventos')}</option>
              </select></label>
            ) : (
              <>
                <label>{L(lang, 'Período', 'Period', 'Période', 'Período')}
              <select value={upcoming ? 'upcoming' : 'past'} onChange={(event) => change({ period: event.target.value })} className={input}>
                  <option value="upcoming">{L(lang, 'Próximos eventos', 'Upcoming events', 'Prochains événements', 'Próximos eventos')}</option>
                  <option value="past">{L(lang, 'Resultados', 'Results', 'Résultats', 'Resultados')}</option>
                </select></label>
                <label className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {L(lang, 'Nacionalidade do atleta', 'Athlete nationality', 'Nationalité de l’athlète', 'Nacionalidad del atleta')}
                  <select
                    id={agendaNationalityId}
                    ref={nationalitySelect}
                    value={nationality}
                    onChange={(event) => change({ nationality: event.target.value })}
                    className={`${input} scroll-mt-24`}
                  >
                    <option value="">{L(lang, 'Todas as nacionalidades', 'All nationalities', 'Toutes les nationalités', 'Todas las nacionalidades')}</option>
                    {nationalityOptions.map((code) => <option key={code} value={code}>{countries.of(code)}</option>)}
                  </select>
                </label>
              </>
            )}
          {view === 'agenda' && upcoming ? <>
            {viewingCountry}
            <EventTimeZoneSelect lang={lang} onChange={() => setPage(0)} />
          </> : null}
          </div>
          {view === 'agenda' ? (
            <details className="border-t border-[var(--rule)] pt-1" open={filtersOpen} onToggle={(event) => {
              const open = event.currentTarget.open
              setFiltersOpen(open)
              try {
                localStorage.setItem(agendaFiltersKey, open ? '1' : '0')
              } catch {
                // The panel can still be opened and closed when storage is unavailable.
              }
            }}>
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">
                <span>{L(lang, 'Mais filtros', 'More filters', 'Plus de filtres', 'Más filtros')}</span> {advancedCount > 0 && '(' + advancedCount + ')'}
              </summary>
              <div className="space-y-2 pb-2">
                {searchForm}
                <div className="flex flex-wrap items-end gap-2">
                  <select value={country} onChange={(event) => change({ country: event.target.value })} className={input}
                    aria-label={L(lang, 'País do evento', 'Host country', 'Pays hôte', 'País anfitrión')}>
                    <option value="">{L(lang, 'Todos os países-sede', 'All host countries', 'Tous les pays hôtes', 'Todos los países anfitriones')}</option>
                    {countryOptions.map((code) => <option key={code} value={code}>{countries.of(code)}</option>)}
                  </select>
                  {upcoming ? (
                    <button type="button" className={`${action} ${onlyFavorites ? 'bg-[var(--panel-hover)]' : ''}`}
                      aria-pressed={onlyFavorites} disabled={!favoritesReady} onClick={() => change({ favorites: onlyFavorites ? '' : '1' })}>
                      <Bookmark size={16} aria-hidden="true" />
                      {L(lang, 'Meus favoritos', 'My favorites', 'Mes favoris', 'Mis favoritos')}
                    </button>
                  ) : null}
                  <label className="grid gap-1 text-xs text-[var(--muted)]">{L(lang, 'De', 'From', 'Du', 'Desde')}
                    <input type="date" value={start} onChange={(event) => change({ start: event.target.value })} className={input} />
                  </label>
                  <label className="grid gap-1 text-xs text-[var(--muted)]">{L(lang, 'Até', 'Through', 'Au', 'Hasta')}
                    <input type="date" value={end} onChange={(event) => change({ end: event.target.value })} className={input} />
                  </label>
                  {onlyFavorites ? null : account?.premium
                    ? <button type="button" disabled={exporting || invalidDates} className={action} onClick={() => void exportAgenda()}><Download size={16} aria-hidden="true" />{L(lang, 'Exportar CSV', 'Export CSV', 'Exporter en CSV', 'Exportar CSV')}</button>
                    : <Link className={action} to={accountPath}>{L(lang, 'Exportação CSV · Premium', 'CSV export · Premium', 'Export CSV · Premium', 'Exportación CSV · Premium')}</Link>}
                </div>
              </div>
            </details>
          ) : null}
          {view === 'agenda' && activeFilters.length ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--rule)] pt-2">
              {activeFilters.map(([key, label]) => (
                <button type="button" key={key} className="min-h-11 max-w-full break-all rounded-md bg-[var(--panel-hover)] px-3 py-1 text-sm" onClick={()=>change({[key]:''})} aria-label={L(lang,'Remover','Remove','Retirer','Quitar')+' '+label}>{label} ×</button>
              ))}
              <button type="button" className={action} onClick={() => change({ org: '', period: '', country: '', nationality: '', start: '', end: '', q: '', favorites: '' })}>
                {L(lang, 'Limpar filtros', 'Clear filters', 'Effacer les filtres', 'Limpiar filtros')}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {problem ? <p role="alert" className="text-sm">{problem}</p> : null}
      {invalidDates && view === 'agenda' ? <p role="alert">{L(lang, 'A data final precisa ser igual ou posterior à inicial.', 'End date must be on or after the start date.', 'La date de fin doit être égale ou postérieure à la date de début.', 'La fecha final debe ser igual o posterior a la inicial.')}</p> : null}
      {!invalidDates && !data && !searchTooShort ? <p role="status" className="text-sm text-[var(--muted)]">{L(lang, 'Carregando…', 'Loading…', 'Chargement…', 'Cargando…')}</p> : null}
      {data?.error ? <div className="flex flex-wrap items-center gap-2">
        <p role="alert">{L(lang, 'Não foi possível carregar os dados.', 'Could not load data.', 'Impossible de charger les données.', 'No se pudieron cargar los datos.')}</p>
        <button className={action} type="button" onClick={() => { setLoaded(null); setLoadAttempt((attempt) => attempt + 1) }}>
          {L(lang, 'Tentar novamente', 'Try again', 'Réessayer', 'Reintentar')}
        </button>
      </div> : null}
      {view === 'favorites' ? (
        <>
          <RecentVisits />
          {!account?.email ? <p className="text-sm text-[var(--muted)]">
            {L(lang, 'Seus favoritos ficam neste dispositivo.', 'Favorites are saved on this device.', 'Les favoris sont enregistrés sur cet appareil.', 'Los favoritos se guardan en este dispositivo.')}{' '}
            <Link className="underline" to={accountPath}>{L(lang, 'Entrar para usar favoritos da conta', 'Sign in to use account favorites', 'Connectez-vous pour utiliser les favoris du compte', 'Inicia sesión para usar los favoritos de tu cuenta')}</Link>
          </p> : null}
          {changedEvents.length > 0 ? (
            <section className={`${panel} p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl">{L(lang, 'Novidades nos favoritos', 'Updates to favorites', 'Nouveautés des favoris', 'Novedades en tus favoritos')}</h2>
                <button type="button" className={action} disabled={alertsBusy} onClick={() => void clearAlerts()}>{L(lang, 'Marcar como lidos', 'Mark as read', 'Marquer comme lues', 'Marcar como leídos')}</button>
              </div>
              <ul className="divide-y divide-[var(--rule)]">
                {changedEvents.map(({ kinds, event }) => <li key={event.path} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <Link to={event.path} state={agendaState} className="font-semibold underline underline-offset-4">
                    {hideSpoilers && kinds.has('result') ? alertLabels.result : event.name}
                  </Link>
                  <span className="text-[var(--muted)]">
                    {[...kinds].filter((kind) => kind !== 'result' || !hideSpoilers).map((kind) => alertLabels[kind]).join(' · ')}
                  </span>
                </li>)}
              </ul>
            </section>
          ) : null}
          {savedEvents.length > 0 ? <section className="space-y-2">
            <h2 className="text-2xl">{L(lang, 'Eventos salvos', 'Saved events', 'Événements enregistrés', 'Eventos guardados')}</h2>
            {itemsList(savedEvents)}
          </section> : null}
          {followedFighters.length > 0 ? <section className="space-y-2">
            <h2 className="text-2xl">{L(lang, 'Lutadores seguidos', 'Followed fighters', 'Combattants suivis', 'Peleadores seguidos')}</h2>
            {itemsList(followedFighters)}
          </section> : null}
          {Object.keys(watching).length>0 && <section>
            <h2 className="text-xl">{L(lang,'Seguindo neste dispositivo','Following on this device','Suivis sur cet appareil','Siguiendo en este dispositivo')}</h2>
            {Object.keys(watching).map(id=><div key={id} className="flex items-center justify-between border-b border-[var(--rule)]"><span>{id.includes('|') ? id.split('|')[1]+' · ' : ''}{orgName(id.split('|')[0])}</span><Follow id={id}/></div>)}
          </section>}
          {favoritesReady && !favorites.length && !Object.keys(watching).length ? <div className={`${panel} space-y-2 p-4`}>
            <p>{L(lang, 'Você ainda não tem favoritos aqui.', 'You have no favorites here yet.', 'Vous n’avez pas encore de favoris ici.', 'Todavía no tienes favoritos aquí.')}</p>
            <div className="flex flex-wrap gap-2">
              <Link className={action} to="/mma">{L(lang, 'Explorar cards', 'Browse cards', 'Explorer les cartes', 'Explorar carteleras')}</Link>
              <Link className={action} to="/mma?view=search&kind=fighter">{L(lang, 'Buscar lutadores', 'Find fighters', 'Trouver des combattants', 'Buscar peleadores')}</Link>
            </div>
          </div> : null}
          {upcomingFavoriteEvents.length ? <section className="space-y-2">
            <h2 className="text-2xl">{L(lang, 'Próximos cards dos favoritos', 'Upcoming cards from favorites', 'Prochaines cartes des favoris', 'Próximas carteleras de favoritos')}</h2>
            {eventsList(upcomingFavoriteEvents)}
          </section> : null}
        </>
      ) : null}
      {organizations.length>0&&<section><h2 className="text-xl">{L(lang,'Organizações','Organizations','Organisations','Organizaciones')}</h2>
      {organizations.map(o=><Link className={action} key={o.id} to={o.basePath||'/home'}>{o.shortName}</Link>)}</section>}
      {view==='search'&&(extra.length>0||items.some(i=>i.kind==='fighter'))&&<h2 className="text-xl">{L(lang,'Lutadores','Fighters','Combattants','Peleadores')}</h2>}
      {directory&&extra.length>0&&<ul className={panel+' divide-y divide-[var(--rule)]'}>{extra.map(slug=>{
        const person=directory[slug]
        return <li key={slug}><Link className="block p-3 sm:px-5 hover:underline" to={'/fighters/'+slug}><b>{person.names.ufc??Object.values(person.names)[0]}</b><p className="text-sm text-[var(--muted)]">{Object.keys(person.names).map(orgName).join(' · ')}</p></Link></li>
      })}</ul>}
      {view==='search'&&items.some(i=>i.kind==='fighter')&&itemsList(items.filter(i=>i.kind==='fighter'))}
      {view==='search'&&items.some(i=>i.kind==='event')&&<><h2 className="text-xl">{L(lang,'Eventos','Events','Événements','Eventos')}</h2>{itemsList(items.filter(i=>i.kind==='event'))}</>}
      {view === 'agenda' && agendaEvents.length ? eventsList(agendaEvents) : null}
      {data && !data.error && (view === 'search' && !data.items.length && !extra.length && !organizations.length || view === 'agenda' && !agendaEvents.length) ?
        <p>{L(lang, 'Nenhum resultado para esses filtros.', 'No matches for these filters.', 'Aucun résultat avec ces filtres.', 'No hay resultados para estos filtros.')}</p> : null}
      {view === 'agenda' && data && (page > 0 || agendaTotal > size) ? (
        <div className="flex gap-2">
          <button type="button" className={action} disabled={page === 0} onClick={() => setPage(page - 1)}>{L(lang, 'Anterior', 'Previous', 'Précédent', 'Anterior')}</button>
          <button type="button" className={action} disabled={(page + 1) * size >= agendaTotal} onClick={() => setPage(page + 1)}>{L(lang, 'Próxima', 'Next', 'Suivant', 'Siguiente')}</button>
        </div>
      ) : null}
      {view === 'search' ? (
        <nav aria-label={L(lang, 'Referências de MMA', 'MMA reference', 'Références MMA', 'Referencias de MMA')} className="flex flex-wrap gap-2">
          <Link className={action} to="/fighters">{L(lang, 'Divisões', 'Weight divisions', 'Catégories de poids', 'Divisiones de peso')}</Link>
          <Link className={action} to="/rankings">Rankings</Link>
          <Link className={action} to="/champions">{L(lang, 'Campeões e história dos cinturões', 'Champions and title history', 'Champions et histoire des titres', 'Campeones e historial de títulos')}</Link>
          <Link className={action} to="/head-to-head">{L(lang, 'Comparar lutadores', 'Compare fighters', 'Comparer les combattants', 'Comparar peleadores')}</Link>
          <Link className={action} to="/record-book">{L(lang, 'Recordes', 'Records', 'Records', 'Récords')}</Link>
        </nav>
      ) : null}
    </section>
  )
}
