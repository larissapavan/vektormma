import {ShareSheet} from '../shared/components/ShareSheet'
import {useDivisionSwipe} from '../shared/hooks/useDivisionSwipe'
import {ArrowUpRight} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {DivisionPulse} from './DivisionPulse'
import {divisionPath,divisionText} from '../seo/division'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Crown, Sparkles, Trophy } from 'lucide-react'

import { L, formatShare, localeTag } from '../i18n/lang'
import { CopyLinkButton } from '../shared/components/CopyLinkButton'
import { DivisionMatrixCard } from '../shared/components/DivisionMatrixCard'
import { FighterAvatar } from '../shared/components/FighterAvatar'
import { FighterBadges, FlagList } from '../shared/components/FighterBadges'
import { badgesForRankings } from '../shared/data/badges'
import { FighterProfileModal } from '../shared/components/FighterProfileModal'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { championLabel, getDivisionName, poundForPoundLabel } from '../shared/data/divisions'
import { getFighterImageUrl, normalizeFighterName, useFighterImages } from '../shared/hooks/useFighterImages'
import { useDataInfo } from '../shared/hooks/useDataInfo'
import { useFighters } from '../shared/hooks/useFighters'
import { useRankings } from '../shared/hooks/useRankings'
import type { FighterProfile, RankingCategory, RankingEntry } from '../shared/types/api'

type Tab = 'division' | 'p4p'

const selectionKeys: Record<Tab, string> = {
  division: 'vektor:ufc-rankings-division',
  p4p: 'vektor:ufc-rankings-p4p',
}

function readRankingSelection(tab: Tab) {
  try {
    return localStorage.getItem(selectionKeys[tab])
  } catch {
    return null
  }
}

export function Rankings({category:routeDivision}:{category?:string}={}) {
  const navigate=useNavigate()
  const { t, i18n } = useTranslation()
  const { rankings, loading, error } = useRankings()
  const { dataInfo } = useDataInfo()
  const refresh = dataInfo?.refresh?.find((source) => source.source === 'rankings')
  const checked = refresh?.last_success
  const moved = rankings.some((category) => category.entries.some((entry) => entry.rank_change))
  // The language menu remounts the router and carries the query to the new address.
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('view') === 'p4p' ? 'p4p' : 'division'
  const setTab = (next: Tab) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'p4p') params.set('view', 'p4p')
    else params.delete('view')
    setSearchParams(params, { replace: true })
  }

  const divisions = useMemo(() => rankings.filter((category) => !category.is_p4p), [rankings])
  const p4pCategories = useMemo(() => rankings.filter((category) => category.is_p4p), [rankings])

  const selectCategory = (parameter: Tab, category: string) => {
    const params = new URLSearchParams(searchParams)
    params.set(parameter, category)
    try {
      localStorage.setItem(selectionKeys[parameter], category)
    } catch {
      // The query still preserves the selection if storage is unavailable.
    }
    if(routeDivision && parameter==='division')navigate(divisionPath(category))
    else setSearchParams(params, { replace: true })
  }
  const selectedDivision = routeDivision ?? searchParams.get('division') ?? readRankingSelection('division')
  const activeDivision = divisions.find((category) => category.category === selectedDivision) ?? divisions[0] ?? null

  const selectedP4p = searchParams.get('p4p') ?? readRankingSelection('p4p')
  const activeP4p = p4pCategories.find((category) => category.category === selectedP4p) ?? p4pCategories[0] ?? null

  const swipe=useDivisionSwipe(tab==='division'?divisions:p4pCategories, (tab==='division'?activeDivision:activeP4p)?.category, category=>selectCategory(tab,category))
  const activeCategory = tab === 'division' ? activeDivision : activeP4p
  const shareParams = new URLSearchParams()
  if (tab === 'p4p') shareParams.set('view', 'p4p')
  if (activeCategory) shareParams.set(tab, activeCategory.category)

  return (
    <div {...swipe} className="space-y-5 sm:space-y-6">
      <PageHeader title={routeDivision && tab==='division'? divisionText(i18n.language,routeDivision).title:t('rankings.title')} description={t('rankings.description')}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="chip-scroll inline-flex max-w-full overflow-x-auto rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            <TabButton active={tab === 'division'} onClick={() => setTab('division')}>
              {t('rankings.categoryRanking')}
            </TabButton>
            <TabButton active={tab === 'p4p'} onClick={() => setTab('p4p')}>
              {t('rankings.p4p')}
            </TabButton>
          </div>
          {!loading && activeCategory ? (
            <CopyLinkButton
              href={routeDivision && tab==='division'?divisionPath(routeDivision):`/rankings?${shareParams}`}
              label={L(i18n.language, 'Compartilhar ranking', 'Share rankings', 'Partager le classement', 'Compartir ranking')}
              className="min-h-10"
              nativeShare
            />
          ) : null}
        </div>
      </PageHeader>
      {!loading && activeCategory && <ShareSheet title={'UFC · '+getDivisionName(activeCategory.category,i18n.language)} lines={activeCategory.entries.map(e=>(e.rank || 'C')+'   '+e.fighter)}/>}
      <Link className="ghost-action inline-flex min-h-11 items-center px-4" to="/explore?tab=rating">{L(i18n.language,'Vektor Rating','Vektor Rating','Vektor Rating','Vektor Rating')} <ArrowUpRight className="inline size-4" aria-hidden="true"/></Link>

      {checked ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-muted)]">
          <span>
            <a href="https://www.ufc.com/rankings" target="_blank" rel="noreferrer" className="underline underline-offset-2">
              {L(i18n.language, 'Última consulta ao UFC', 'Last checked with UFC', 'Dernière consultation de l’UFC', 'Última consulta a UFC')}
            </a>
            {' · '}<time dateTime={checked}>{formatDate(checked, i18n.language)}</time>
          </span>
          {rankings.length && !moved && !refresh?.failing_since ? (
            <span>{L(i18n.language, 'Posições sem alterações na última consulta', 'Positions unchanged at the last check', 'Positions inchangées lors de la dernière consultation', 'Posiciones sin cambios en la última consulta')}</span>
          ) : null}
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="error-note">{error}</p>
      ) : null}

      {loading ? (
        <section className="grid gap-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <LoadingSkeleton key={index} className="h-[64px]" />
          ))}
        </section>
      ) : tab === 'division' ? (
        <DivisionView divisions={divisions} active={activeDivision} onSelect={(category) => selectCategory('division', category)} />
      ) : (
        <P4pView categories={p4pCategories} active={activeP4p} onSelect={(category) => selectCategory('p4p', category)} />
      )}
    </div>
  )
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center whitespace-nowrap rounded-sm px-4 text-sm font-semibold transition-colors ${
        active
          ? 'bg-[var(--text-primary)] text-[var(--bg-surface)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {children}
    </button>
  )
}

function DivisionView({
  divisions,
  active,
  onSelect,
}: {
  divisions: RankingCategory[]
  active: RankingCategory | null
  onSelect: (category: string) => void
}) {
  const { t, i18n } = useTranslation()

  if (!active) {
    return (
      <p className="px-4 py-12 text-center text-sm text-[var(--text-muted)]">{t('rankings.rankingsUnavailable')}</p>
    )
  }

  return (
    <div className="space-y-6">
      <div className="max-w-sm">
        <label htmlFor="ranking-division" className="mb-1.5 block text-label font-semibold text-[var(--text-muted)]">
          {t('rankings.division')}
        </label>
        <select
          id="ranking-division"
          value={active.category}
          onChange={(event) => onSelect(event.target.value)}
          className="soft-input w-full rounded-sm px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none"
        >
          {divisions.map((division) => (
            <option key={division.category} value={division.category}>
              {getDivisionName(division.category, i18n.language)}
            </option>
          ))}
        </select>
      </div>

      <DivisionPulse key={active.category} active={active} lang={i18n.language}/>
      <RankingList entries={active.entries} womens={active.category.startsWith("Women")} />

      <DivisionMatrixCard key={active.category} category={active.category} />
    </div>
  )
}

function P4pView({
  categories,
  active,
  onSelect,
}: {
  categories: RankingCategory[]
  active: RankingCategory | null
  onSelect: (category: string) => void
}) {
  const { t, i18n } = useTranslation()

  if (!active) {
    return (
      <p className="px-4 py-12 text-center text-sm text-[var(--text-muted)]">{t('rankings.rankingsUnavailable')}</p>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => {
          const fallbackLabel = poundForPoundLabel(category.category, i18n.language)
          const group = category.category.match(/\b(women|men)['’]s\b/i)?.[1].toLowerCase()
          const label = group === 'women'
            ? L(i18n.language, 'Feminino', 'Women’s', 'Féminin', 'Femenino')
            : group === 'men'
              ? L(i18n.language, 'Masculino', 'Men’s', 'Masculin', 'Masculino')
              : fallbackLabel
          return (
            <button
              key={category.category}
              type="button"
              onClick={() => onSelect(category.category)}
              aria-pressed={category.category === active.category}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-sm border px-3 text-sm font-semibold transition-colors ${
                category.category === active.category
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-surface)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {label}
            </button>
          )
        })}
      </div>

      <RankingList entries={active.entries} womens={active.category.startsWith("Women")} />
    </div>
  )
}



function RankingList({ entries, womens }: { entries: RankingEntry[]; womens: boolean }) {
  const { i18n } = useTranslation()
  const { fighters } = useFighters()
  const [profileName, setProfileName] = useState<string | null>(null)
  const { imageByName } = useFighterImages()
  const profileFor = useMemo(() => {
    const index = new Map(fighters.map((fighter) => [normalizeFighterName(fighter.name), fighter]))
    return (name: string) => index.get(normalizeFighterName(name))
  }, [fighters])
  const imageUrlFor = useMemo(() => {
    const profileByName = new Map(fighters.map((fighter) => [normalizeFighterName(fighter.name), fighter]))
    return (name: string) => getFighterImageUrl(name, imageByName, profileByName.get(normalizeFighterName(name))?.image_url)
  }, [fighters, imageByName])

  const champion = entries.find((entry) => entry.rank === 0)
  const contenders = entries.filter((entry) => entry.rank > 0)

  return (
    <section className="standings" aria-label={L(i18n.language, 'Atletas ranqueados', 'Ranked athletes', 'Combattants classés', 'Peleadores clasificados')} >
      <div className="flex min-h-10 items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2">
        <h2 className="section-title">
          {L(i18n.language, 'Lutadores ranqueados', 'Ranked athletes', 'Combattants classés', 'Peleadores clasificados')}
        </h2>
        <span className="shrink-0 text-sm text-[var(--text-muted)]">
          {contenders.length + (champion ? 1 : 0)} {L(i18n.language, 'atletas', 'listed', 'listés', 'registrados')}
        </span>
      </div>
      <div className="divide-y divide-[var(--border-subtle)]">
      {champion ? (
        <RankingRow
          entry={champion}
          imageUrl={imageUrlFor(champion.fighter)}
          profile={profileFor(champion.fighter)}
          onOpenProfile={setProfileName}
          isChampion
          womens={womens}
        />
      ) : null}
      {contenders.map((entry) => (
        <RankingRow
          key={entry.fighter}
          entry={entry}
          imageUrl={imageUrlFor(entry.fighter)}
          profile={profileFor(entry.fighter)}
          onOpenProfile={setProfileName}
        />
      ))}
      {!champion && contenders.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-[var(--text-muted)]">
          {L(i18n.language, 'Nenhum atleta ranqueado nesta categoria.', 'No ranked athletes in this category.', 'Aucun combattant classé dans cette catégorie.', 'No hay peleadores clasificados en esta división.')}
        </div>
      ) : null}
      </div>

      {profileName ? (
        <FighterProfileModal
          key={profileName}
          name={profileName}
          onClose={() => setProfileName(null)}
          onSelectFighter={setProfileName}
        />
      ) : null}
    </section>
  )
}

function RankingRow({
  entry,
  imageUrl,
  profile,
  onOpenProfile,
  isChampion = false,
  womens = false,
}: {
  entry: RankingEntry
  imageUrl: string | null
  profile?: FighterProfile
  onOpenProfile: (name: string) => void
  isChampion?: boolean
  womens?: boolean
}) {
  const { i18n } = useTranslation()
  const label = championLabel(i18n.language, womens || Boolean(profile?.division?.startsWith("Women")))

  const content = (
    <>
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center font-display text-lg font-bold tabular-nums ${
          isChampion ? 'title-rank' : 'text-[var(--text-secondary)]'
        }`}
      >
        {isChampion ? <Crown className="h-4 w-4" /> : entry.rank}
      </span>

      <FighterAvatar name={entry.fighter} imageUrl={imageUrl} highlight={isChampion} className="h-12 w-12" />

      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
          {profile ? <FlagList fighter={profile} /> : null}
          <span className="min-w-0 truncate">{entry.fighter}</span>
        </p>
        {profile ? <FighterBadges badges={badgesForRankings(profile.badges)} className="mt-1" /> : null}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--text-muted)]">
          <RankChangeBadge change={entry.rank_change} />
          {isChampion ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-[var(--gold-fill)] px-2 py-0.5 text-xs font-bold text-[#10151d]">
              <Trophy className="h-3.5 w-3.5" /> {label}
            </span>
          ) : null}
          {entry.win_rate !== null ? <span>{L(i18n.language, 'Taxa de vitória', 'Win rate', 'Taux de victoire', 'Porcentaje de victorias')}: {formatShare(entry.win_rate, i18n.language)}</span> : null}
          {entry.last_fight ? <span>{L(i18n.language, 'Última luta', 'Last fight', 'Dernier combat', 'Última pelea')}: {formatDate(entry.last_fight, i18n.language)}</span> : null}
        </div>
      </div>

    </>
  )

  const base = '-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-sm px-2 py-3 sm:gap-4'

  return profile ? (
    <button
      type="button"
      onClick={() => onOpenProfile(profile.name)}
      aria-label={
        L(
          i18n.language,
          `${entry.fighter}, ${entry.rank === 0 ? label.toLocaleLowerCase(i18n.language) : `${entry.rank}º lugar`}. Ver perfil`,
          `${entry.fighter}, rank ${entry.rank || 'champion'}. View profile`,
          `${entry.fighter}, ${entry.rank === 0 ? label.toLocaleLowerCase(i18n.language) : `rang ${entry.rank}`}. Voir le profil`,
          `${entry.fighter}, ${entry.rank === 0 ? label.toLocaleLowerCase(i18n.language) : `puesto ${entry.rank}`}. Ver perfil`,
        )
      }
      className={`${base} cursor-pointer text-left transition-colors hover:bg-[var(--bg-surface-hover)]`}
    >
      {content}
    </button>
  ) : (
    <article className={base}>{content}</article>
  )
}

function RankChangeBadge({ change }: { change: string | null }) {
  const { i18n: { language } } = useTranslation()
  if (!change) return null

  if (change === 'up' || change === 'down') {
    const rising = change === 'up'
    const Icon = rising ? ArrowUp : ArrowDown
    return (
      <span className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-label font-semibold ${rising
        ? 'border-[var(--accent-green)]/30 bg-[var(--accent-green)]/10 text-[var(--text-green)]'
        : 'border-[var(--rule)] bg-[var(--panel)] text-[var(--text-red)]'}`}>
        <Icon className="h-3 w-3" aria-hidden="true" />
        {rising
          ? L(language, 'Subiu', 'Moved up', 'En hausse', 'Subió')
          : L(language, 'Caiu', 'Moved down', 'En baisse', 'Bajó')}
      </span>
    )
  }

  return (
    <span className="type-tech rounded-sm border border-[var(--border-subtle)] px-2 py-0.5 text-label font-semibold text-[var(--text-muted)]">
      {change === 'new' ? L(language, 'Entrou', 'New entry', 'Nouvelle entrée', 'Ingresó') : change}
    </span>
  )
}

function formatDate(date: string, lang: string = 'en-US'): string {
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  return parsed.toLocaleDateString(localeTag(lang), { year: 'numeric', month: 'short', day: 'numeric' })
}
