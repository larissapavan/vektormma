import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import {
  CalendarDays,
  ExternalLink,
  LayoutGrid,
  List,
  Medal,
  Radio,
  Search,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'

import { FighterAvatar } from '../shared/components/FighterAvatar'
import { L, localeTag, uiLang, type UiLang } from '../i18n/lang'
import { ChampionBelt } from '../shared/components/ChampionBelt'
import { FlagList } from '../shared/components/FighterBadges'
import { BADGES, getBadgeLabel } from '../shared/data/badges'
import { championLabel, getDivisionName } from '../shared/data/divisions'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { FighterProfileModal } from '../shared/components/FighterProfileModal'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { localizeCountryName } from '../shared/data/fightLabels'
import { isKnownActive, isKnownRetired } from '../shared/data/fighterStatusOverrides'
import {
  compareFighters,
  divisionHistory,
  divisionalRanks,
  foldName,
  historyOf,
  rankLabel,
  ranksOf,
  type HistoryEntry,
} from '../shared/data/fighterOrder'
import { useFighters } from '../shared/hooks/useFighters'
import { useChampions } from '../shared/hooks/useChampions'
import { useRankings } from '../shared/hooks/useRankings'
import { getFighterImageUrl, useFighterImages, type FighterImageRecord } from '../shared/hooks/useFighterImages'
import { photoRightsText, usePhotoCredit } from '../shared/hooks/usePhotoCredit'
import { useClearUrlParams, useUrlParam } from '../shared/hooks/useUrlParam'
import { STYLE_TRAITS, TRAIT_MIN, stylePools, styleOf, traitLabel, type StyleKey } from '../shared/data/style'
import type { FighterProfile } from '../shared/types/api'

type UfcStatus = 'active' | 'former' | 'never'

type DivisionGroup = {
  key: string
  label: string
  limit: string
  match: (fighter: FighterProfile) => boolean
}

// The UFC runs three women's divisions today. The discontinued Women's Featherweight (a handful of former fighters)
// has no tab of its own: those fighters are listed under Open Class.
/** The division bar's first choice: every division on one page instead of one at a time. */
const ALL_DIVISIONS = 'all'

const divisionGroups: DivisionGroup[] = [
  { key: 'flyweight', label: 'Flyweight', limit: '125 lb', match: byDivision('flyweight') },
  { key: 'bantamweight', label: 'Bantamweight', limit: '135 lb', match: byDivision('bantamweight') },
  { key: 'featherweight', label: 'Featherweight', limit: '145 lb', match: byDivision('featherweight') },
  { key: 'lightweight', label: 'Lightweight', limit: '155 lb', match: byDivision('lightweight') },
  { key: 'welterweight', label: 'Welterweight', limit: '170 lb', match: byDivision('welterweight') },
  { key: 'middleweight', label: 'Middleweight', limit: '185 lb', match: byDivision('middleweight') },
  { key: 'light-heavyweight', label: 'Light Heavyweight', limit: '205 lb', match: byDivision('light heavyweight') },
  { key: 'heavyweight', label: 'Heavyweight', limit: '265 lb', match: byDivision('heavyweight') },
  {
    key: 'w-strawweight',
    label: "Women's Strawweight",
   
    limit: '115 lb',
    match: byDivision("women's strawweight"),
  },
  {
    key: 'w-flyweight',
    label: "Women's Flyweight",
   
    limit: '125 lb',
    match: byDivision("women's flyweight"),
  },
  {
    key: 'w-bantamweight',
    label: "Women's Bantamweight",
   
    limit: '135 lb',
    match: byDivision("women's bantamweight"),
  },
  {
    key: 'open-class',
    label: 'Open Class / Unclassified',
   
    limit: 'Mixed',
    match: (fighter) => !divisionGroups.slice(0, -1).some((group) => group.match(fighter)),
  },
]

const STANCE_NAMES: Record<UiLang, Record<string, string> | null> = {
  en: null,
  pt: {
    Orthodox: 'Destro (Ortodoxo)',
    Southpaw: 'Canhoto',
    Switch: 'Ambidestro (Troca de base)',
    Open: 'Base aberta',
    'Open Stance': 'Base aberta',
    Sideways: 'Base lateral',
    Unknown: 'Desconhecida',
    'All stances': 'Todas as bases',
  },
  fr: {
    Orthodox: 'Droitier (orthodoxe)',
    Southpaw: 'Gaucher',
    Switch: 'Ambidextre (change de garde)',
    Open: 'Garde ouverte',
    'Open Stance': 'Garde ouverte',
    Sideways: 'Garde de profil',
    Unknown: 'Inconnue',
    'All stances': 'Toutes les gardes',
  },
  es: {
    Orthodox: 'Diestro (ortodoxo)',
    Southpaw: 'Zurdo',
    Switch: 'Ambidiestro (cambia de guardia)',
    Open: 'Guardia abierta',
    'Open Stance': 'Guardia abierta',
    Sideways: 'Guardia lateral',
    Unknown: 'Desconocida',
    'All stances': 'Todas las guardias',
  },
}

function stanceLabel(stance: string, language: string | boolean | null | undefined) {
  return STANCE_NAMES[uiLang(language)]?.[stance] ?? stance
}

/** Age ranges, both ends included, by their value in the address. */
const AGE_RANGES: Record<string, [number, number]> = { 'up-to-25': [0, 25], '26-30': [26, 30], '31-35': [31, 35], '36-plus': [36, 200] }
const MOMENTS = ['booked', 'newcomer', 'away'] as const
const YEAR_MS = 365.25 * 24 * 3600 * 1000
const EXTRA_FILTERS = ['stance', 'badge', 'country', 'age', 'style', 'moment'] as const

/** Whether a fighter is in the moment asked for: a fight booked, in the UFC for under a year, or a year without fighting. */
function inMoment(fighter: FighterProfile, moment: string, today: number): boolean {
  if (moment === 'booked') return Boolean(fighter.next_fight)
  const since = (day: string | null | undefined) => (day ? today - new Date(`${day}T00:00:00`).getTime() : null)
  if (moment === 'newcomer') {
    const debut = since(fighter.ufc_debut)
    return debut != null && debut >= 0 && debut < YEAR_MS
  }
  const last = since(fighter.ufc_last_fight)
  return fighter.ufc_status === 'active' && last != null && last > YEAR_MS
}

/** Cards rendered per page in a division; the biggest divisions hold several hundred fighters. A phone gets fewer: each card is tall. */
const PAGE_SIZE = typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches ? 12 : 24

export function Fighters() {
  const { t, i18n } = useTranslation()
  const { fighters, loading, error } = useFighters()
  const { imageByName } = useFighterImages()
  const { rankings } = useRankings()
  const ranks = useMemo(() => divisionalRanks(rankings), [rankings])
  const { data: champions } = useChampions()
  const history = useMemo(() => divisionHistory(champions?.reigns ?? []), [champions])
  // A division's own history: its champions, interim champions and title challengers, plus Hall of Famers filed there.
  const historyFor = useCallback(
    (group: DivisionGroup) => {
      const people = history.get(group.label.toLowerCase()) ?? new Map<string, HistoryEntry>()
      return (fighter: FighterProfile) => historyOf(fighter, people, group.match(fighter))
    },
    [history],
  )
  // Every filter lives in the address, so a filtered list can be shared and the back button returns to it.
  const [query, setQuery] = useUrlParam('q')
  const [stanceFilter, setStanceFilter] = useUrlParam('stance', 'All stances')
  const [badgeFilter, setBadgeFilter] = useUrlParam('badge')
  const [countryFilter, setCountryFilter] = useUrlParam('country')
  const [ageFilter, setAgeFilter] = useUrlParam('age', '', Object.keys(AGE_RANGES))
  const [styleFilter, setStyleFilter] = useUrlParam('style', '', STYLE_TRAITS)
  const [momentFilter, setMomentFilter] = useUrlParam('moment', '', MOMENTS)
  const [activeFilter, setActiveFilter] = useUrlParam('status', 'all', ['all', 'active', 'former'])
  const [activeDivision, setActiveDivision] = useUrlParam('division', 'lightweight', [ALL_DIVISIONS, ...divisionGroups.map((group) => group.key)])
  // The roster starts in comparison view. Shared gallery links still open the photo grid.
  const [view, setView] = useUrlParam('view', 'list', ['grid', 'list'])
  const clearFilters = useClearUrlParams(EXTRA_FILTERS)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [searchParams, setSearchParams] = useSearchParams()
  // Deep link from other pages (e.g. Champions): /fighters?fighter=<name> opens that profile.
  const [selectedFighter, setSelectedFighter] = useState<string | null>(() => searchParams.get('fighter'))

  const statusOf = useCallback((fighter: FighterProfile): UfcStatus => {
    if (isKnownActive(fighter.name)) return 'active'
    const status = fighter.ufc_status ?? 'never'
    // A fighter on the manual retirement list did fight in the UFC, so they are former, not unknown.
    return isKnownRetired(fighter.name) ? 'former' : status
  }, [])

  const statusCounts = useMemo(() => {
    const counts: Record<UfcStatus, number> = { active: 0, former: 0, never: 0 }
    for (const fighter of fighters) counts[statusOf(fighter)] += 1
    return counts
  }, [fighters, statusOf])

  const stances = useMemo(
    () => ['All stances', ...Array.from(new Set(fighters.map((fighter) => fighter.stance).filter(Boolean))).sort()],
    [fighters],
  )

  // Every country with UFC fighters, by its name on screen, with how many fighters each one has.
  const countries = useMemo(() => {
    const byCode = new Map<string, { name: string; count: number }>()
    for (const fighter of fighters) {
      for (const nation of nationalitiesOf(fighter)) {
        const entry = byCode.get(nation.code) ?? { name: countryLabel(nation, i18n.language), count: 0 }
        entry.count += 1
        byCode.set(nation.code, entry)
      }
    }
    return [...byCode.entries()]
      .map(([code, entry]) => ({ code, ...entry }))
      .sort((a, b) => a.name.localeCompare(b.name, localeTag(i18n.language)))
  }, [fighters, i18n.language])

  const pools = useMemo(() => stylePools(fighters), [fighters])
  const [today] = useState(() => Date.now())

  const visibleFighters = useMemo(() => {
    const term = foldText(query.trim())
    const ages = AGE_RANGES[ageFilter]
    return fighters.filter((fighter) => {
      const matchesName =
        !term ||
        foldText(fighter.name).includes(term) ||
        (fighter.nickname ? term.split(/\s+/).every(word=>foldText(fighter.name+' '+fighter.nickname).includes(word)) : false)
      const matchesStance = stanceFilter === 'All stances' || fighter.stance === stanceFilter
      const matchesBadge = !badgeFilter || (fighter.badges ?? []).includes(badgeFilter)
      const matchesStatus = activeFilter === 'all' || statusOf(fighter) === activeFilter
      const matchesCountry = !countryFilter || nationalitiesOf(fighter).some((nation) => nation.code === countryFilter)
      if (!(matchesName && matchesStance && matchesBadge && matchesStatus && matchesCountry)) return false
      if (ages && (fighter.age == null || Math.floor(fighter.age) < ages[0] || Math.floor(fighter.age) > ages[1])) return false
      if (momentFilter && !inMoment(fighter, momentFilter, today)) return false
      return !styleFilter || (styleOf(fighter, pools)[styleFilter as StyleKey].percentile ?? 0) >= TRAIT_MIN
    })
  }, [fighters, query, stanceFilter, badgeFilter, countryFilter, ageFilter, styleFilter, momentFilter, activeFilter, statusOf, pools, today])

  const groupedFighters = useMemo(() => {
    const groups = new Map<string, FighterProfile[]>()
    const isActive = (fighter: FighterProfile) => statusOf(fighter) === 'active'
    for (const group of divisionGroups) {
      const groupRanks = ranksOf(ranks, group.label)
      const pastOf = historyFor(group)
      // A fighter ranked in a division, or who held or fought for its belt, shows there too even when the record files
      // them in another one (Holloway, ranked at lightweight, is filed at featherweight), so the list has no gaps.
      const inGroup = (fighter: FighterProfile) => group.match(fighter) || groupRanks.has(foldName(fighter.name)) || pastOf(fighter) !== null
      groups.set(group.key, visibleFighters.filter(inGroup).sort((a, b) => compareFighters(a, b, groupRanks, isActive, pastOf)))
    }
    return groups
  }, [visibleFighters, ranks, statusOf, historyFor])

  const hasAnyResults = visibleFighters.length > 0
  const extraCount = [stanceFilter !== 'All stances', badgeFilter, countryFilter, ageFilter, styleFilter, momentFilter].filter(Boolean).length
  const isSearching = query.trim() !== '' || extraCount > 0
  // Searching must show what it found: when the chosen division has no match, open the first one that does.
  const showAll = activeDivision === ALL_DIVISIONS
  const shownDivision =
    !showAll && isSearching && (groupedFighters.get(activeDivision)?.length ?? 0) === 0
      ? (divisionGroups.find((group) => (groupedFighters.get(group.key)?.length ?? 0) > 0)?.key ?? activeDivision)
      : activeDivision
  const featuredGroup = divisionGroups.find((group) => group.key === shownDivision) ?? divisionGroups[0]
  const featuredFighters = groupedFighters.get(featuredGroup.key) ?? []

  return (
    <div className="space-y-5 sm:space-y-7">
      <PageHeader
        title={t('fighters.division')}
        description={t('fighters.subtitle')}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label={L(i18n.language, 'Navegar por divisão', 'Browse divisions', 'Parcourir les catégories', 'Explorar divisiones')} className="division-filter hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-2 lg:block">
          <p className="px-3 pb-2 pt-2 text-xs font-semibold tracking-wide text-[var(--muted)]">{L(i18n.language, 'CATEGORIAS DE PESO', 'WEIGHT CLASSES', 'CATÉGORIES DE POIDS', 'DIVISIONES DE PESO')}</p>
          <ul>
            {[{ key: ALL_DIVISIONS, label: L(i18n.language, 'Todas as categorias', 'All divisions', 'Toutes les catégories', 'Todas las divisiones'), count: visibleFighters.length }, ...divisionGroups.map((group) => ({
              key: group.key,
              label: getDivisionName(group.label, i18n.language),
              count: groupedFighters.get(group.key)?.length ?? 0,
            }))].map(({ key, label, count }) => (
              <li key={key}>
                <button
                  type="button"
                  aria-pressed={shownDivision === key}
                  onClick={() => setActiveDivision(key)}
                  className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-sm px-3 py-2 text-left text-sm ${shownDivision === key ? 'bg-[var(--brand-wash)] font-bold' : 'font-medium hover:bg-[var(--panel-hover)]'}`}
                >
                  <span>{label}</span>
                  <span className="text-xs tabular-nums text-[var(--muted)]">{count.toLocaleString(localeTag(i18n.language))}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-4">
          <div className="grid gap-2.5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 lg:flex">
              <div className="soft-input col-span-2 flex min-w-0 flex-1 items-center gap-2.5 rounded-sm px-3 py-2.5">
                <Search className="h-4 w-4 shrink-0 text-[var(--text-red)]" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('fighters.search')}
                  aria-label={t('fighters.search')}
                  className="w-full min-w-0 bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                />
              </div>
              <select
                aria-label={L(i18n.language, 'Categoria de peso', 'Weight class', 'Catégorie de poids', 'División de peso')}
                value={shownDivision}
                onChange={(event) => setActiveDivision(event.target.value)}
                className="soft-input w-full min-w-0 px-3 text-sm lg:hidden"
              >
                <option value={ALL_DIVISIONS}>{L(i18n.language, 'Todas as categorias', 'All divisions', 'Toutes les catégories', 'Todas las divisiones')}</option>
                {divisionGroups.map((group) => (
                  <option key={group.key} value={group.key}>{getDivisionName(group.label, i18n.language)}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setFiltersOpen((current) => !current)}
                aria-expanded={filtersOpen}
                aria-controls="fighter-extra-filters"
                className="ghost-action inline-flex shrink-0 items-center gap-1.5 rounded-sm px-3 text-sm"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                {L(i18n.language, 'Filtros', 'Filters', 'Filtres', 'Filtros')}
                {extraCount ? (
                  <span className="grid h-5 min-w-5 place-items-center rounded-sm bg-[var(--ink)] px-1 text-label text-[var(--on-ink)]">{extraCount}</span>
                ) : null}
              </button>
            </div>
            <div id="fighter-extra-filters" className={`${filtersOpen ? 'grid' : 'hidden'} gap-2.5 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-3 sm:grid-cols-2 lg:grid-cols-3`}>
            <select
              value={stanceFilter}
              onChange={(event) => setStanceFilter(event.target.value)}
              aria-label={L(i18n.language, 'Filtrar por base', 'Filter by stance', 'Filtrer par garde', 'Filtrar por guardia')}
              className="soft-input rounded-sm px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none"
            >
              {stances.map((stance) => (
                <option key={stance} value={stance}>
                  {stanceLabel(stance, i18n.language)}
                </option>
              ))}
            </select>
            <select
              value={countryFilter}
              onChange={(event) => setCountryFilter(event.target.value)}
              aria-label={L(i18n.language, 'Filtrar por país', 'Filter by country', 'Filtrer par pays', 'Filtrar por país')}
              className="soft-input rounded-sm px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none"
            >
              <option value="">{L(i18n.language, 'Todos os países', 'All countries', 'Tous les pays', 'Todos los países')}</option>
              {countries.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.name} ({country.count.toLocaleString(localeTag(i18n.language))})
                </option>
              ))}
            </select>
            <select
              value={badgeFilter}
              onChange={(event) => setBadgeFilter(event.target.value)}
              aria-label={L(i18n.language, 'Filtrar por selo ou origem', 'Filter by badge or origin', 'Filtrer par badge ou origine', 'Filtrar por insignia u origen')}
              className="soft-input rounded-sm px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none"
            >
              <option value="">{L(i18n.language, 'Todos os selos e origens', 'All badges and origins', 'Tous les badges et origines', 'Todas las insignias y orígenes')}</option>
              {Object.entries(BADGES).map(([key]) => (
                <option key={key} value={key}>
                  {getBadgeLabel(key, i18n.language)}
                </option>
              ))}
            </select>
            <select
              value={ageFilter}
              onChange={(event) => setAgeFilter(event.target.value)}
              aria-label={L(i18n.language, 'Filtrar por idade', 'Filter by age', 'Filtrer par âge', 'Filtrar por edad')}
              className="soft-input rounded-sm px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none"
            >
              <option value="">{L(i18n.language, 'Todas as idades', 'All ages', 'Tous les âges', 'Todas las edades')}</option>
              <option value="up-to-25">{L(i18n.language, 'Até 25 anos', 'Up to 25', 'Jusqu’à 25 ans', 'Hasta 25 años')}</option>
              <option value="26-30">{L(i18n.language, '26 a 30 anos', '26 to 30', '26 à 30 ans', '26 a 30 años')}</option>
              <option value="31-35">{L(i18n.language, '31 a 35 anos', '31 to 35', '31 à 35 ans', '31 a 35 años')}</option>
              <option value="36-plus">{L(i18n.language, '36 anos ou mais', '36 or older', '36 ans ou plus', '36 años o más')}</option>
            </select>
            <select
              value={styleFilter}
              onChange={(event) => setStyleFilter(event.target.value)}
              aria-label={L(i18n.language, 'Filtrar por estilo', 'Filter by style', 'Filtrer par style', 'Filtrar por estilo')}
              title={L(i18n.language, 'Os 25% com os maiores números da divisão', 'The top 25% of the division', 'Les 25 % les plus élevés de la catégorie', 'El 25 % con los números más altos de la división')}
              className="soft-input rounded-sm px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none"
            >
              <option value="">{L(i18n.language, 'Todos os estilos', 'All styles', 'Tous les styles', 'Todos los estilos')}</option>
              {STYLE_TRAITS.map((key) => (
                <option key={key} value={key}>
                  {traitLabel(key, i18n.language)}
                </option>
              ))}
            </select>
            <select
              value={momentFilter}
              onChange={(event) => setMomentFilter(event.target.value)}
              aria-label={L(i18n.language, 'Filtrar por momento', 'Filter by moment', 'Filtrer par moment', 'Filtrar por momento')}
              className="soft-input rounded-sm px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none"
            >
              <option value="">{L(i18n.language, 'Qualquer momento', 'Any moment', 'Tous les moments', 'Cualquier momento')}</option>
              <option value="booked">{L(i18n.language, 'Com luta marcada', 'Fight booked', 'Combat programmé', 'Con pelea programada')}</option>
              <option value="newcomer">{L(i18n.language, 'Estreou há menos de 1 ano', 'In the UFC under a year', 'À l’UFC depuis moins d’un an', 'Debutó hace menos de 1 año')}</option>
              <option value="away">{L(i18n.language, 'Há mais de 1 ano sem lutar', 'Over a year without a fight', 'Plus d’un an sans combattre', 'Más de 1 año sin pelear')}</option>
            </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <div role="group" aria-label={L(i18n.language, 'Status do lutador', 'Fighter status', 'Statut du combattant', 'Estado del peleador')} className="chip-scroll inline-flex max-w-full overflow-x-auto rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              <ActiveTabButton active={activeFilter === 'all'} onClick={() => setActiveFilter('all')} count={fighters.length}>
                {t('fighters.all')}
              </ActiveTabButton>
              <ActiveTabButton active={activeFilter === 'active'} onClick={() => setActiveFilter('active')} count={statusCounts.active}>
                <Radio className="h-3 w-3" /> {t('fighters.activeOnly')}
              </ActiveTabButton>
              <ActiveTabButton active={activeFilter === 'former'} onClick={() => setActiveFilter('former')} count={statusCounts.former}>
                {t('fighters.former')}
              </ActiveTabButton>
            </div>
            {extraCount ? (
              <button type="button" onClick={clearFilters} className="ghost-action inline-flex min-h-11 cursor-pointer items-center px-4 text-sm">
                {L(i18n.language, 'Limpar filtros', 'Clear filters', 'Effacer les filtres', 'Quitar filtros')}
              </button>
            ) : null}
            <div className="ml-auto flex items-center gap-3">
              <div role="group" aria-label={L(i18n.language, 'Modo de exibição', 'Display mode', 'Mode d’affichage', 'Modo de visualización')} className="inline-flex border border-[var(--rule)]">
                <ViewButton active={view === 'grid'} onClick={() => setView('grid')} icon={LayoutGrid} label={L(i18n.language, 'Grade com fotos', 'Photo grid', 'Grille de photos', 'Cuadrícula con fotos')} />
                <ViewButton active={view === 'list'} onClick={() => setView('list')} icon={List} label={L(i18n.language, 'Lista', 'List', 'Liste', 'Lista')} />
              </div>
            </div>
          </div>

        {error ? <p role="alert" className="error-note">{error}</p> : null}

        {loading ? (
          <section className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <LoadingSkeleton key={index} className="h-[210px]" />
            ))}
          </section>
        ) : hasAnyResults ? (
          <div className="space-y-6">
            <div className="min-w-0">
              {showAll ? (
                // Every division with a match, one after the other, each in its own order and with its own "show more".
                <div className="space-y-12">
                  {divisionGroups
                    .filter((group) => (groupedFighters.get(group.key)?.length ?? 0) > 0)
                    .map((group) => (
                      <DivisionPanel
                        key={group.key}
                        group={group}
                        fighters={groupedFighters.get(group.key) ?? []}
                        ranks={ranksOf(ranks, group.label)}
                        pastOf={historyFor(group)}
                        imageByName={imageByName}
                        onSelectFighter={setSelectedFighter}
                        view={view}
                      />
                    ))}
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  <DivisionPanel
                    key={featuredGroup.key}
                    group={featuredGroup}
                    fighters={featuredFighters}
                    ranks={ranksOf(ranks, featuredGroup.label)}
                    pastOf={historyFor(featuredGroup)}
                    imageByName={imageByName}
                    onSelectFighter={setSelectedFighter}
                    view={view}
                  />
                </AnimatePresence>
              )}
            </div>
          </div>
        ) : (
          <div className="px-4 py-12 text-center">
            <p className="type-display text-2xl text-[var(--text-primary)]">
              {L(i18n.language, 'Nenhum lutador encontrado', 'No fighters found', 'Aucun combattant trouvé', 'No se encontraron peleadores')}
            </p>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              {L(
                i18n.language,
                'Tente ajustar os termos de busca ou mudar os filtros para encontrar outros lutadores.',
                'Adjust the search or filter to explore another fighter profile in the database.',
                'Ajustez la recherche ou les filtres pour trouver un autre profil dans la base.',
                'Intenta ajustar la búsqueda o los filtros para explorar otro perfil de la base de datos.',
              )}
            </p>
          </div>
        )}
        </div>
      </div>

      {selectedFighter ? (
        <FighterProfileModal
          key={selectedFighter}
          name={selectedFighter}
          onClose={() => {
            setSelectedFighter(null)
            if (!searchParams.has('fighter')) return
            const rest = new URLSearchParams(searchParams)
            rest.delete('fighter')
            setSearchParams(rest, { replace: true })
          }}
          onSelectFighter={setSelectedFighter}
        />
      ) : null}
    </div>
  )
}

function ActiveTabButton({
  active,
  onClick,
  count,
  children,
}: {
  active: boolean
  onClick: () => void
  count: number
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-2 py-1.5 text-xs font-semibold transition-colors xs:px-3 ${
        active
          ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {children}
      <CountPill active={active}>{count}</CountPill>
    </button>
  )
}

function CountPill({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`hidden min-w-[1.6em] xs:inline-flex items-center justify-center rounded-sm px-1.5 py-px text-label font-bold tabular-nums ${
        active ? 'bg-[var(--bg-surface)]/20 text-[var(--bg-surface)]' : 'bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]'
      }`}
    >
      {children}
    </span>
  )
}

function DivisionPanel({
  group,
  fighters,
  ranks,
  pastOf,
  imageByName,
  onSelectFighter,
  view = 'list',
}: {
  group: DivisionGroup
  fighters: FighterProfile[]
  ranks: Map<string, number>
  pastOf: (fighter: FighterProfile) => HistoryEntry | null
  imageByName: Map<string, FighterImageRecord>
  onSelectFighter: (name: string) => void
  view?: string
}) {
  const { i18n } = useTranslation()
  // Show a page at a time; the list starts over whenever the filters hand it a different set of fighters.
  const [paging, setPaging] = useState({ source: fighters, limit: PAGE_SIZE })
  if (paging.source !== fighters) setPaging({ source: fighters, limit: PAGE_SIZE })
  const limit = paging.source === fighters ? paging.limit : PAGE_SIZE
  const shown = fighters.slice(0, limit)
  const remaining = fighters.length - shown.length
  const groupLabel = getDivisionName(group.label, i18n.language)

  return (
    <motion.section
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -10 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
    >
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1 pb-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold leading-tight sm:text-2xl">{groupLabel}</h2>
        </div>
        <p className="text-base text-[var(--muted)]">
          <span className="font-bold tabular-nums text-[var(--ink)]">{fighters.length.toLocaleString(localeTag(i18n.language))}</span>{' '}
          {L(i18n.language, 'lutadores', 'fighters', 'combattants', 'peleadores')}
          {' · '}
          {group.limit === 'Mixed' ? L(i18n.language, 'misto', 'mixed', 'mixte', 'mixto') : group.limit}
        </p>
      </div>

      <div>
        {fighters.length && view === 'grid' ? (
          <ul className="grid grid-cols-2 gap-3 border-t border-[var(--rule)] pt-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4 xl:grid-cols-5">
            {shown.map((fighter) => (
              <FighterTile
                key={fighter.name}
                fighter={fighter}
                rank={rankLabel(fighter, ranks)}
                past={pastOf(fighter)}
                womens={group.label.startsWith("Women's")}
                imageUrl={getFighterImageUrl(fighter.name, imageByName, fighter.image_url)}
                onSelect={() => onSelectFighter(fighter.name)}
              />
            ))}
          </ul>
        ) : fighters.length ? (
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)]">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">{groupLabel}</caption>
              <thead className="bg-[var(--panel-hover)] text-xs font-semibold text-[var(--muted)]">
                <tr>
                  <th scope="col" className="w-12 px-2 py-3 text-center sm:w-16">{L(i18n.language, 'Pos.', 'Rank', 'Rang', 'Pos.')}</th>
                  <th scope="col" className="px-1 py-3">{L(i18n.language, 'Lutador', 'Fighter', 'Combattant', 'Peleador')}</th>
                  <th scope="col" className="w-16 px-1 py-3 text-right sm:w-20">{L(i18n.language, 'Cartel', 'Record', 'Bilan', 'Récord')}</th>
                  <th scope="col" className="hidden px-3 py-3 text-right md:table-cell">{L(i18n.language, 'Idade', 'Age', 'Âge', 'Edad')}</th>
                  <th scope="col" className="hidden px-3 py-3 text-right md:table-cell">{L(i18n.language, 'Altura', 'Height', 'Taille', 'Altura')}</th>
                  <th scope="col" className="hidden px-3 py-3 text-right md:table-cell">{L(i18n.language, 'Envergadura', 'Reach', 'Allonge', 'Alcance')}</th>
                  <th scope="col" className="w-8 sm:w-12"><span className="sr-only">UFCStats</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((fighter) => (
                  <FighterDivisionRow
                    key={fighter.name}
                    fighter={fighter}
                    rank={rankLabel(fighter, ranks)}
                    past={pastOf(fighter)}
                    womens={group.label.startsWith("Women's")}
                    imageUrl={getFighterImageUrl(fighter.name, imageByName, fighter.image_url)}
                    onSelect={() => onSelectFighter(fighter.name)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-4 py-12 text-center">
            <p className="type-display text-xl text-[var(--text-primary)]">
              {L(i18n.language, 'Nenhum atleta nesta categoria', 'No athletes in this division', 'Aucun combattant dans cette catégorie', 'No hay atletas en esta división')}
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--text-muted)]">
              {L(
                i18n.language,
                `Nenhum lutador correspondente aos filtros atuais em ${groupLabel}.`,
                `The current search or stance filter has no matching fighters in ${group.label}.`,
                `La recherche ou le filtre de garde actuel ne trouve aucun combattant en ${group.label}.`,
                `La búsqueda o el filtro de guardia actual no encuentra peleadores en ${groupLabel}.`,
              )}
            </p>
          </div>
        )}
        {remaining > 0 ? (
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setPaging({ source: fighters, limit: limit + PAGE_SIZE })}
              className="primary-action inline-flex items-center justify-center px-6"
            >
              {L(i18n.language, `Mostrar mais ${Math.min(PAGE_SIZE, remaining)}`, `Show ${Math.min(PAGE_SIZE, remaining)} more`, `Afficher ${Math.min(PAGE_SIZE, remaining)} de plus`, `Mostrar ${Math.min(PAGE_SIZE, remaining)} más`)}
            </button>
            <button
              type="button"
              onClick={() => setPaging({ source: fighters, limit: fighters.length })}
              className="ghost-action inline-flex items-center justify-center px-6"
            >
              {L(i18n.language, `Mostrar todos (${fighters.length.toLocaleString('pt-BR')})`, `Show all ${fighters.length.toLocaleString('en-US')}`, `Tout afficher (${fighters.length.toLocaleString(localeTag(i18n.language))})`, `Mostrar todos (${fighters.length.toLocaleString('es-419')})`)}
            </button>
          </div>
        ) : null}
        {fighters.length > PAGE_SIZE ? (
          <p className="mt-3 text-center text-sm text-[var(--muted)]" aria-live="polite">
            {L(
              i18n.language,
              `Exibindo ${shown.length.toLocaleString('pt-BR')} de ${fighters.length.toLocaleString('pt-BR')}`,
              `Showing ${shown.length.toLocaleString('en-US')} of ${fighters.length.toLocaleString('en-US')}`,
              `Affichage de ${shown.length.toLocaleString(localeTag(i18n.language))} sur ${fighters.length.toLocaleString(localeTag(i18n.language))}`,
              `Mostrando ${shown.length.toLocaleString('es-419')} de ${fighters.length.toLocaleString('es-419')}`,
            )}
          </p>
        ) : null}
      </div>
    </motion.section>
  )
}

/** What the fighter did for the division's belt, as a short line under the numbers. */
function HistoryNote({ past, womens }: { past: HistoryEntry; womens: boolean }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const label = {
    champion: womens
      ? L(lang, 'Ex-campeã', 'Former champion', 'Ancienne championne', 'Excampeona')
      : L(lang, 'Ex-campeão', 'Former champion', 'Ancien champion', 'Excampeón'),
    interim: womens
      ? L(lang, 'Ex-campeã interina', 'Former interim champion', 'Ancienne championne intérimaire', 'Excampeona interina')
      : L(lang, 'Ex-campeão interino', 'Former interim champion', 'Ancien champion intérimaire', 'Excampeón interino'),
    challenger: L(lang, 'Disputou o cinturão', 'Fought for the title', 'A disputé le titre', 'Disputó el título'),
    hof: getBadgeLabel('hof', lang),
  }[past.mark]
  const Icon = past.mark === 'champion' || past.mark === 'interim' ? Trophy : Medal
  return (
    <span className="mr-3 mt-1 inline-flex items-center gap-1 text-[13px] font-bold">
      <Icon className={`h-3.5 w-3.5 ${past.mark === 'champion' ? 'text-[var(--gold)]' : ''}`} aria-hidden="true" />
      {label}
    </span>
  )
}

function FighterDivisionRow({ fighter, rank, past, womens, imageUrl, onSelect }: {
  fighter: FighterProfile
  rank: string | null
  past: HistoryEntry | null
  womens: boolean
  imageUrl: string | null
  onSelect: () => void
}) {
  const { i18n: { language: lang } } = useTranslation()
  const measure = (value: number | null | undefined, unit = '') => value ? `${Math.round(value)}${unit}` : '—'
  const record = fighter.wins != null && fighter.losses != null
    ? `${fighter.wins}–${fighter.losses}${fighter.draws ? `–${fighter.draws}` : ''}`
    : '—'

  return (
    <tr className="border-t border-[var(--rule)] hover:bg-[var(--panel-hover)]">
      <td className="px-2 text-center text-sm font-bold tabular-nums text-[var(--muted)]">
        <span title={rank === 'C' ? championLabel(lang, womens) : undefined}>{rank ?? '—'}</span>
      </td>
      <th scope="row" className="min-w-0 px-1 font-normal">
        <button
          type="button"
          onClick={onSelect}
          aria-label={L(lang, `${fighter.name}. Ver perfil`, `${fighter.name}. View profile`, `${fighter.name}. Voir le profil`, `${fighter.name}. Ver perfil`)}
          className="flex min-h-12 w-full items-center gap-2 py-2 text-left underline-offset-4 hover:underline sm:gap-3"
        >
          <FighterAvatar name={fighter.name} imageUrl={imageUrl} className="h-9 w-9 sm:h-10 sm:w-10" />
          <span className="min-w-0">
            <span className="block break-words font-semibold leading-tight">{fighter.name}</span>
            {fighter.next_fight ? (
              <span className="mt-0.5 block text-xs text-[var(--muted)]">
                {L(lang, 'Luta marcada', 'Fight booked', 'Combat prévu', 'Pelea confirmada')}
              </span>
            ) : past && !rank ? <HistoryNote past={past} womens={womens} /> : null}
          </span>
        </button>
      </th>
      <td className="px-1 text-right font-semibold tabular-nums">{record}</td>
      <td className="hidden px-3 text-right tabular-nums text-[var(--muted)] md:table-cell">{measure(fighter.age)}</td>
      <td className="hidden px-3 text-right tabular-nums text-[var(--muted)] md:table-cell">{measure(fighter.height_cm, ' cm')}</td>
      <td className="hidden px-3 text-right tabular-nums text-[var(--muted)] md:table-cell">{measure(fighter.reach_cm, ' cm')}</td>
      <td className="px-1 text-center">
        {fighter.fighter_url ? (
          <a
            href={fighter.fighter_url}
            target="_blank"
            rel="noreferrer"
            aria-label={L(lang, `${fighter.name} no UFCStats (abre em nova aba)`, `${fighter.name} on UFCStats (opens in a new tab)`, `${fighter.name} sur UFCStats (s’ouvre dans un nouvel onglet)`, `${fighter.name} en UFCStats (se abre en una pestaña nueva)`)}
            className="inline-grid h-10 w-8 place-items-center text-[var(--muted)] hover:text-[var(--ink)] sm:w-10"
          >
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
          </a>
        ) : null}
      </td>
    </tr>
  )
}

function ViewButton({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: LucideIcon; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={`grid h-11 w-11 place-items-center ${active ? 'bg-[var(--ink)] text-[var(--on-ink)]' : 'text-[var(--muted)] hover:bg-[var(--panel)] hover:text-[var(--ink)]'}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/** One fighter in the photo grid: a tall portrait with the rank on it, then name, record and division facts. */
function FighterTile({
  fighter,
  rank,
  past,
  womens,
  imageUrl,
  onSelect,
}: {
  fighter: FighterProfile
  rank: string | null
  past: HistoryEntry | null
  womens: boolean
  imageUrl?: string | null
  onSelect: () => void
}) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const credit = usePhotoCredit(imageUrl ?? undefined)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showImage = Boolean(imageUrl) && failedUrl !== imageUrl
  const initials = fighter.name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const facts = [
    formatRecord(fighter, lang),
    fighter.age ? `${Math.floor(fighter.age)} ${L(lang, 'anos', 'yrs', 'ans', 'años')}` : null,
  ].filter(Boolean)

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-label={L(lang, `${fighter.name}. Ver perfil`, `${fighter.name}. View profile`, `${fighter.name}. Voir le profil`, `${fighter.name}. Ver perfil`)}
        className="group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] text-left hover:bg-[var(--panel-hover)]"
      >
        <span
          title={credit && showImage ? photoRightsText(credit, lang) : undefined}
          className="relative block aspect-[4/3] w-full overflow-hidden bg-[var(--track)]"
        >
          {showImage ? (
            <img
              src={imageUrl ?? undefined}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedUrl(imageUrl ?? null)}
              className="absolute inset-0 h-full w-full object-contain object-bottom transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <span className="absolute inset-0 grid place-items-center font-display text-4xl font-black text-[var(--muted)]">{initials}</span>
          )}
          {rank ? (
            <span
              className="absolute left-0 top-0 min-w-9 bg-[var(--ink)] px-2 py-1 text-center font-display text-lg font-black tabular-nums leading-none text-[var(--on-ink)]"
              title={rank === 'C' ? championLabel(lang, womens) : undefined}
            >
              {rank}
            </span>
          ) : null}
          {fighter.belt ? (
            <span className="absolute right-1.5 top-1.5">
              <ChampionBelt />
            </span>
          ) : null}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1 p-3">
          <span className="flex min-w-0 items-start gap-1.5">
            <FlagList fighter={fighter} />
            <span className="min-w-0 break-words font-display text-lg font-black leading-[1.05] [hyphens:auto]">{fighter.name}</span>
          </span>
          <span className="text-sm tabular-nums text-[var(--muted)]">{facts.join(' · ')}</span>
          {past && !rank ? <HistoryNote past={past} womens={womens} /> : null}
          {fighter.next_fight ? (
            <span title={`${fighter.next_fight.event_name}: vs ${fighter.next_fight.opponent}`} className="inline-flex items-center gap-1 text-[13px] font-bold">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {L(lang, 'Luta marcada', 'Fight booked', 'Combat prévu', 'Pelea confirmada')}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  )
}

function byDivision(target: string) {
  return (fighter: FighterProfile) => {
    const division = (fighter.division ?? '').toLowerCase()
    if (target === 'heavyweight' && division.includes('light heavyweight')) return false
    return division.includes(target) && (target.startsWith("women's") || !division.includes("women's"))
  }
}

function formatRecord(fighter: FighterProfile, language: string | boolean = false) {
  return `${fighter.wins ?? 0}-${fighter.losses ?? 0}${fighter.draws ? `-${fighter.draws}` : ''} ${L(language, 'cartel', 'record', 'palmarès', 'récord')}`
}

/** The fighter's countries, as the flags show them: every nationality, or the single country of the record. */
function nationalitiesOf(fighter: FighterProfile): { name: string; code: string }[] {
  if (fighter.nationalities?.length) return fighter.nationalities.filter((nation): nation is { name: string; code: string } => Boolean(nation.code))
  return fighter.country_code ? [{ name: fighter.country ?? '', code: fighter.country_code }] : []
}

/** A country's name on screen; a record with only the code ("br") gets the name from the browser. */
function countryLabel(nation: { name: string; code: string }, language: string): string {
  const localized = localizeCountryName(nation.name, language)
  if (localized) return localized
  try {
    return new Intl.DisplayNames([localeTag(language)], { type: 'region' }).of(nation.code.toUpperCase()) ?? nation.code.toUpperCase()
  } catch {
    return nation.code.toUpperCase()
  }
}

function foldText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}
