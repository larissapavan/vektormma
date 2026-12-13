import { createContext, useContext, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, ChevronRight, Flame, Minus, Shield, ThumbsDown, Trophy, X } from 'lucide-react'

import { L, localeTag, pick, uiLang, type ByLang, type UiLang } from '../i18n/lang'
import { FighterAvatar } from '../shared/components/FighterAvatar'
import { FighterBadges, FlagList } from '../shared/components/FighterBadges'
import { badgesForRankings } from '../shared/data/badges'
import { FighterProfileModal } from '../shared/components/FighterProfileModal'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { PageHeader } from '../shared/components/ui/PageHeader'
import { championLabel, divisionLimit, divisionOrder, getDivisionName } from '../shared/data/divisions'
import { METHOD_WORDS, translateTechnique } from '../shared/data/fightLabels'
import { useChampions } from '../shared/hooks/useChampions'
import { useFighterImages, getFighterImageUrl, normalizeFighterName } from '../shared/hooks/useFighterImages'
import { useFighterLookup } from '../shared/hooks/useFighterLookup'
import { useFighters } from '../shared/hooks/useFighters'
import type { ChampionSummary, RecordCategory, TitleFight, TitleReign } from '../shared/types/api'

type Tab = 'positive' | 'negative' | 'multi'

const MULTI_DIVISION_KEY = 'multi_division_champions'

/** Opens a fighter's profile on top of this page, so closing it leaves the reader exactly where they were. */
const OpenProfileContext = createContext<(name: string) => void>(() => undefined)

type ViewKey = 'current' | 'greatest' | 'records'

export function Champions() {
  const { t, i18n } = useTranslation()
  const { data, loading, error } = useChampions()
  const [tab, setTab] = useState<Tab>('positive')
  const multiDivision = data?.records.find((category) => category.key === MULTI_DIVISION_KEY)
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('view')
  const validViews: ViewKey[] = ['current', 'greatest', 'records']
  const view: ViewKey = validViews.includes(requested as ViewKey) ? (requested as ViewKey) : 'current'
  const chooseView = (next: ViewKey) => setSearchParams(next === 'current' ? {} : { view: next }, { replace: true })
  const [profileName, setProfileName] = useState<string | null>(null)

  const views: { key: ViewKey; label: string }[] = [
    { key: 'current', label: t('champions.current') },
    { key: 'greatest', label: t('champions.greatest') },
    { key: 'records', label: t('champions.records') },
  ]
  const recordTabs: { key: Tab; label: string }[] = [
    { key: 'positive', label: t('champions.positive') },
    { key: 'negative', label: t('champions.negative') },
    { key: 'multi', label: t('champions.multi') },
  ]
  const sectionLabel = L(i18n.language, 'Seções', 'Sections', 'Sections', 'Secciones')
  const recordLabel = L(i18n.language, 'Categorias de recordes', 'Record categories', 'Catégories de records', 'Categorías de récords')
  const sidebar = 'rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-2'
  const option = (active: boolean) => `flex min-h-11 w-full cursor-pointer items-center rounded-sm px-2 py-2 text-left text-xs sm:px-3 sm:text-sm ${active ? 'bg-[var(--brand-wash)] font-bold' : 'font-medium hover:bg-[var(--panel-hover)]'}`

  return (
    <OpenProfileContext.Provider value={setProfileName}>
      <div className="space-y-6">
        <PageHeader title={t('champions.title')} description={t('champions.description')} />

        <div className="grid items-start gap-6 lg:grid-cols-[12rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label={sectionLabel} className={sidebar}>
            <div role="tablist" aria-label={sectionLabel} className="grid grid-cols-3 gap-1 lg:grid-cols-1">
              {views.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`champions-tab-${key}`}
                  aria-selected={view === key}
                  aria-controls="champions-panel"
                  onClick={() => chooseView(key)}
                  className={option(view === key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {view === 'records' ? (
              <div role="group" aria-label={recordLabel} className="mt-2 grid grid-cols-3 gap-1 border-t border-[var(--rule)] pt-2 lg:grid-cols-1">
                <p className="col-span-full px-3 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">{recordLabel}</p>
                {recordTabs.map(({ key, label }) => (
                  <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={option(tab === key)}>
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
          </nav>
          <div id="champions-panel" role="tabpanel" aria-labelledby={`champions-tab-${view}`} className="min-w-0 space-y-4">
            {error ? (
              <p role="alert" className="error-note">{error}</p>
            ) : null}

            {loading || !data ? (
              <section className="grid gap-2.5 md:grid-cols-2">
                {Array.from({ length: 6 }).map((_, index) => (
                  <LoadingSkeleton key={index} className="h-[90px]" />
                ))}
              </section>
            ) : (
              <>
                {view === 'current' ? <CurrentChampionsSection reigns={data.current_champions} history={data.reigns ?? []} titleHistories={data.title_histories} /> : null}
                {view === 'greatest' ? <GreatestChampionsSection champions={data.greatest_champions} /> : null}
                {view === 'records' ? (
                  <section className="space-y-4">
                    <h2 className="font-display text-2xl font-extrabold">{recordTabs.find(({ key }) => key === tab)?.label}</h2>

                    {tab === 'multi' ? (
                      multiDivision ? <MultiDivisionSection category={multiDivision} /> : null
                    ) : (
                      <div className="grid gap-2.5">
                        {data.records
                          .filter((category) => category.kind === tab && category.key !== MULTI_DIVISION_KEY)
                          .map((category) => (
                            <RecordCard key={category.key} category={category} />
                          ))}
                      </div>
                    )}
                  </section>
                ) : null}
              </>
            )}
          </div>
        </div>

        {profileName ? (
          <FighterProfileModal
            key={profileName}
            name={profileName}
            onClose={() => setProfileName(null)}
            onSelectFighter={setProfileName}
            titleHistory={<>
              <h2 className="font-display text-2xl font-extrabold">{t('champions.records')}</h2>
              <ChampionTimeline fights={data?.title_histories?.[profileName] ?? multiDivision?.entries.find((entry) => entry.champion === profileName)?.title_fights ?? []} />
            </>}
          />
        ) : null}
      </div>
    </OpenProfileContext.Provider>
  )
}

function formatFightDate(date: string | null | undefined, lang: string = 'en-US') {
  if (!date) return null
  const parsed = new Date(`${date}T00:00:00`)
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(localeTag(lang), { year: 'numeric', month: 'short', day: 'numeric' })
}

const RESULT_METHODS: Record<string, ByLang> = {
  'KO/TKO': { en: 'KO/TKO', pt: 'nocaute (KO/TKO)', fr: 'KO/TKO', es: 'nocaut (KO/TKO)' },
  SUB: { en: 'submission', pt: 'finalização', fr: 'soumission', es: 'sumisión' },
  'U-DEC': { en: 'unanimous decision', pt: 'decisão unânime', fr: 'décision unanime', es: 'decisión unánime' },
  'S-DEC': { en: 'split decision', pt: 'decisão dividida', fr: 'décision partagée', es: 'decisión dividida' },
  'M-DEC': { en: 'majority decision', pt: 'decisão majoritária', fr: 'décision majoritaire', es: 'decisión mayoritaria' },
  DQ: { en: 'disqualification', pt: 'desqualificação', fr: 'disqualification', es: 'descalificación' },
}

function describeLastFight(fight: NonNullable<TitleReign['last_fight']>, lang: string = 'en-US') {
  const outcome = fight.result === 'win' ? L(lang, 'Vitória', 'Win', 'Victoire', 'Victoria') : fight.result === 'loss' ? L(lang, 'Derrota', 'Loss', 'Défaite', 'Derrota') : L(lang, 'Sem resultado', 'No result', 'Sans résultat', 'Sin resultado')
  const methodObj = fight.method ? RESULT_METHODS[fight.method] : null
  const methodStr = methodObj ? pick(lang, methodObj) : fight.method
  const method = methodStr ? L(lang, ` por ${methodStr}`, ` by ${methodStr}`, ` par ${methodStr}`, ` por ${methodStr}`) : ''
  const round = fight.round ? ` (R${fight.round})` : ''
  const date = formatFightDate(fight.date, lang)
  return `${outcome}${method}${round}${date ? ` · ${date}` : ''}`
}

type CompactStat = { label: string; value: string }

function CompactChampionCard({
  name,
  imageUrl,
  badge,
  subtitle,
  current = false,
  womens = false,
  stats,
  onClick,
  ariaLabel,
  expanded,
  controls,
}: {
  name: string
  imageUrl: string | null
  badge?: React.ReactNode
  subtitle: string
  current?: boolean
  womens?: boolean
  stats: CompactStat[]
  onClick: () => void
  ariaLabel: string
  expanded?: boolean
  controls?: string
}) {
  const { i18n } = useTranslation()
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={expanded}
      aria-controls={controls}
      className="@container flex w-full min-w-0 cursor-pointer items-center gap-3 border-b border-[var(--rule)] px-3 py-3.5 text-left hover:bg-[var(--panel)]"
    >
      <div className="relative shrink-0">
        <FighterAvatar name={name} className="h-12 w-12" imageUrl={imageUrl} />
        {badge}
      </div>

      <div className="min-w-0 flex-1">
        <p className="font-display text-xl font-extrabold leading-tight sm:text-2xl" title={name}>
          {name}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm text-[var(--muted)]">{subtitle}</p>
          {current ? (
            <span className="shrink-0 rounded-sm border border-[var(--rule)] px-1.5 py-0.5 text-xs font-semibold">
              {championLabel(i18n.language, womens)}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-sm text-[var(--muted)] @min-[29rem]:hidden">{stats.map((stat) => `${stat.value} ${stat.label.toLowerCase()}`).join(' · ')}</p>
      </div>

      <div className="hidden shrink-0 items-center gap-3 text-right @min-[29rem]:flex">
        {stats.map((stat) => (
          <Stat key={stat.label} label={stat.label} value={stat.value} />
        ))}
      </div>
      {expanded !== undefined ? (
        <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-[var(--text-main)] transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`} />
      ) : null}
    </button>
  )
}

function RankBadge({ rank, goat = false }: { rank: number; goat?: boolean }) {
  if (goat) {
    return (
      <span className="type-num absolute -bottom-1 -left-1 grid h-5 place-items-center rounded-sm border border-[var(--rule)] bg-[var(--gold-fill)] px-1 text-label font-bold leading-none text-[#10151d]">
        GOAT
      </span>
    )
  }
  return (
    <span
      className={`type-num absolute -bottom-1 -left-1 grid h-5 min-w-5 place-items-center rounded-sm border px-1 text-label leading-none ${
        rank === 1 ? 'border-[var(--gold-fill)] bg-[var(--gold-fill)] text-[#10151d]' : 'border-[var(--ink)] bg-[var(--ink)] text-[var(--on-ink)]'
      }`}
    >
      {rank === 1 ? <Trophy className="h-3 w-3" /> : rank}
    </span>
  )
}

function divisionTitleBouts(division: string | undefined, titleHistories?: Record<string, TitleFight[]>) {
  const unique = new Map<string, { fighter: string; fight: TitleFight; defendingChampion?: string }>()
  for (const [fighter, fights] of Object.entries(titleHistories ?? {})) {
    for (const fight of fights) {
      if (fight.division !== division) continue
      const pair = [fighter, fight.opponent].map(normalizeFighterName).sort()
      const key = fight.source_url || JSON.stringify([fight.date, fight.event, pair])
      const previous = unique.get(key)
      const defendingChampion = fight.role === 'defense' || fight.role === 'lost_title' ? fighter : previous?.defendingChampion
      const display = !previous || fight.result === 'win' ? { fighter, fight } : previous
      unique.set(key, { ...display, defendingChampion })
    }
  }
  return [...unique.values()].map((bout) => {
    const { fighter, fight, defendingChampion } = bout
    if (fight.result !== 'win' || !defendingChampion || defendingChampion === fighter) return bout
    return { ...bout, fight: { ...fight, opponent: defendingChampion } }
  }).sort((a, b) => (b.fight.date ?? '').localeCompare(a.fight.date ?? ''))
}

function CurrentChampionsSection({ reigns, history, titleHistories }: { reigns: TitleReign[]; history: TitleReign[]; titleHistories?: Record<string, TitleFight[]> }) {
  const { t, i18n } = useTranslation()
  const openProfile = useContext(OpenProfileContext)
  const { fighters } = useFighters()
  const { imageByName } = useFighterImages()
  const profileByName = useMemo(() => new Map(fighters.map((fighter) => [normalizeFighterName(fighter.name), fighter])), [fighters])
  const [selectedDivision, setSelectedDivision] = useState<string>()
  const lang = i18n.language
  const divisions = [...new Set([...reigns, ...history].map((reign) => reign.division))]
    .sort((a, b) => divisionOrder(a) - divisionOrder(b))
  const division = selectedDivision ?? divisions[0]
  const current = reigns.filter((reign) => reign.division === division)
  const divisionName = division ? getDivisionName(division, lang) : ''
  const divisionReigns = history.filter((reign) => reign.division === division)
  const selectorLabel = L(lang, 'Categoria de peso', 'Weight class', 'Catégorie de poids', 'División de peso')
  const bouts = divisionTitleBouts(division, titleHistories)

  if (!division) return null

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 pb-2">
        <h2 className="font-display text-2xl font-extrabold sm:text-3xl">{t('champions.current')}</h2>
        <p className="text-sm text-[var(--muted)]">
          {divisions.length} {L(i18n.language, 'categorias', 'divisions', 'catégories', 'divisiones')}
        </p>
      </div>

      <select aria-label={selectorLabel} value={division} onChange={(event) => setSelectedDivision(event.target.value)} className="soft-input min-h-11 w-full px-3 text-sm md:hidden">
        {divisions.map((name) => <option key={name} value={name}>{getDivisionName(name, lang)}</option>)}
      </select>
      <div role="group" aria-label={selectorLabel} className="hidden flex-wrap gap-1 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-2 md:flex">
        {divisions.map((name) => (
          <button key={name} type="button" aria-pressed={name === division} onClick={() => setSelectedDivision(name)}
            className={`min-h-10 rounded-sm px-3 text-sm ${name === division ? 'bg-[var(--brand-wash)] font-bold' : 'hover:bg-[var(--panel-hover)]'}`}>
            {getDivisionName(name, lang)}
          </button>
        ))}
      </div>
      <section aria-label={divisionName} className="space-y-3">
        {current.length ? (
          <ul className={`grid overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] ${current.length > 1 ? 'sm:grid-cols-2' : ''}`}>
            {current.map((reign) => {
              const profile = profileByName.get(normalizeFighterName(reign.champion))
              const record = profile ? `${profile.wins ?? 0}-${profile.losses ?? 0}-${profile.draws ?? 0}` : null
              const limit = divisionLimit(reign.division, i18n.language)
              const last = reign.last_fight
              const divisionLabel = getDivisionName(reign.division, i18n.language)

              return (
                <li key={`${reign.champion}-${reign.title_type}`} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => openProfile(reign.champion)}
                    aria-label={L(i18n.language, `${reign.champion}, campeão peso ${divisionLabel}. Ver perfil`, `${reign.champion}, ${reign.division} champion. View profile`, `${reign.champion}, champion ${reign.division}. Voir le profil`, `${reign.champion}, campeón de ${divisionLabel}. Ver perfil`)}
                    className="row-link flex flex-1 cursor-pointer flex-col gap-2.5 p-3 sm:p-4 text-left hover:bg-[var(--panel)]"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-bold">{divisionLabel}</span>
                      {limit ? <span className="text-xs text-[var(--muted)]">{limit}</span> : null}
                    </span>
                    <span className="flex items-center gap-3">
                      <FighterAvatar
                        name={reign.champion}
                        imageUrl={getFighterImageUrl(reign.champion, imageByName, profile?.image_url)}
                        className="h-14 w-14 sm:h-16 sm:w-16"
                      />
                      <span className="min-w-0">
                        {profile?.nickname ? <span className="block text-xs text-[var(--muted)]">“{profile.nickname}”</span> : null}
                        <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-display text-xl font-extrabold leading-tight sm:text-2xl">
                          {profile ? <FlagList fighter={profile} className="h-3 w-[18px]" /> : null}
                          <span className="min-w-0 break-words">{reign.champion}</span>
                        </span>
                        {record ? <span className="block text-xs">{L(i18n.language, `Cartel ${record}`, `Record ${record}`, `Palmarès ${record}`, `Récord ${record}`)}</span> : null}
                      </span>
                    </span>
                    <FighterBadges badges={badgesForRankings(profile?.badges)} />
                    <span className="flex flex-wrap gap-x-4 gap-y-1">
                      <span className="inline-flex items-baseline gap-1">
                        <span className="text-sm font-bold tabular-nums">{reign.days_held ?? '—'}</span>
                        <span className="text-xs text-[var(--muted)]">{t('champions.daysHeld')}</span>
                      </span>
                      <span className="inline-flex items-baseline gap-1">
                        <span className="text-sm font-bold tabular-nums">{reign.defenses_count}</span>
                        <span className="text-xs text-[var(--muted)]">{t('champions.defenses')}</span>
                      </span>
                    </span>
                    {last ? (
                      <span className="block text-xs leading-relaxed">
                        <span className="font-bold">{L(i18n.language, 'Última luta', 'Last fight', 'Dernier combat', 'Última pelea')}:</span> vs. {last.opponent}
                        <span className="block text-[var(--muted)]">{describeLastFight(last, i18n.language)}</span>
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : <p className="text-sm text-[var(--muted)]">{L(lang, 'Sem campeão atual registrado.', 'No current champion on record.', 'Aucun champion actuel enregistré.', 'Sin campeón actual registrado.')}</p>}
        <DivisionStory reigns={divisionReigns} />
        <DivisionHistory key={division} division={division} reigns={divisionReigns} />
        <section className="space-y-2">
          <h3 className="font-display text-xl font-extrabold">{L(lang, 'Histórico de lutas por cinturão', 'Title fight history', 'Historique des combats de titre', 'Historial de peleas por el título')}</h3>
          {bouts.length ? (
            <ol className="divide-y divide-[var(--rule)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)]">
              {bouts.map(({ fighter, fight, defendingChampion }) => <TitleFightRow key={JSON.stringify([fight.date, fight.event, fighter, fight.opponent])} fight={fight} fighter={fighter} reigns={divisionReigns} defendingChampion={defendingChampion} />)}
            </ol>
          ) : <p className="text-sm text-[var(--muted)]">{L(lang, 'Nenhuma disputa registrada para esta categoria.', 'No title fights on record for this division.', 'Aucun combat de titre enregistré pour cette catégorie.', 'No hay peleas por el título registradas en esta categoría.')}</p>}
        </section>
      </section>
    </section>
  )
}

const END_LABELS: Record<string, string> = {
  lost_title_fight: 'Lost the belt',
  vacated: 'Vacated',
  stripped: 'Stripped',
  unified: 'Unified with the undisputed belt',
  won_undisputed: 'Won the undisputed title',
}

const END_LABELS_PT: Record<string, string> = {
  lost_title_fight: 'Perdeu o cinturão em luta',
  vacated: 'Vagou o cinturão',
  stripped: 'O UFC retirou o título',
  unified: 'Unificado ao cinturão linear',
  won_undisputed: 'Conquistou o cinturão linear',
}

const END_LABELS_FR: Record<string, string> = {
  lost_title_fight: 'A perdu la ceinture',
  vacated: 'Titre laissé vacant',
  stripped: 'Titre retiré',
  unified: 'Unifié avec la ceinture incontestée',
  won_undisputed: 'A remporté le titre incontesté',
}

const END_LABELS_ES: Record<string, string> = {
  lost_title_fight: 'Perdió el cinturón',
  vacated: 'Dejó vacante el cinturón',
  stripped: 'Despojado del cinturón',
  unified: 'Unificado con el cinturón indiscutido',
  won_undisputed: 'Ganó el cinturón indiscutido',
}

function ordinal(value: number, language: string | boolean = false) {
  const lang = uiLang(language)
  if (lang === 'pt') return `${value}º`
  if (lang === 'es') return `${value}.º`
  if (lang === 'fr') return value === 1 ? '1er' : `${value}e`
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[value % 10] ?? 'th'
  return `${value}${suffix}`
}

function endReasonLabel(reason: string, language: string | boolean) {
  const lang = uiLang(language)
  if (lang === 'pt') return END_LABELS_PT[reason] ?? reason
  if (lang === 'fr') return END_LABELS_FR[reason] ?? reason
  if (lang === 'es') return END_LABELS_ES[reason] ?? reason
  return END_LABELS[reason] ?? null
}

// Keyed by reign start and division so a fighter's other reigns keep their own context.
const REIGN_END_CONTEXT: Record<string, ByLang> = {
  'Heavyweight/2025-06-21': {
    pt: 'Aspinall deixou o cinturão vago por uma lesão no olho após uma dedada de Ciryl Gane no UFC 321. A luta terminou sem resultado.',
    en: 'Aspinall vacated the title due to an eye injury after an eye poke from Ciryl Gane at UFC 321. The fight ended in a no contest.',
    fr: 'Aspinall a laissé le titre vacant en raison d’une blessure à l’œil après un doigt dans l’œil de Ciryl Gane à l’UFC 321. Le combat s’est terminé sans décision.',
    es: 'Aspinall dejó el título vacante por una lesión ocular tras un piquete de ojo de Ciryl Gane en UFC 321. La pelea quedó sin resultado.',
  },
  "Women's Flyweight/2024-09-14": {
    pt: 'Valentina Shevchenko deixou o cinturão vago por uma lesão nos ligamentos do ombro e das costas, segundo seu treinador, Pavel Fedotov. O UFC cancelou a luta originalmente marcada contra Natália Silva no UFC 332, e Wang Cong entrou no lugar de Shevchenko.',
    en: 'Valentina Shevchenko vacated the title due to ligament injuries in her shoulder and back, according to her coach Pavel Fedotov. The UFC canceled the originally scheduled bout against Natália Silva at UFC 332, and Wang Cong replaced Shevchenko.',
    fr: 'Valentina Shevchenko a laissé le titre vacant à la suite de lésions aux ligaments de l’épaule et du dos, selon son entraîneur Pavel Fedotov. L’UFC a annulé le combat initialement prévu contre Natália Silva à l’UFC 332, et Wang Cong a remplacé Shevchenko.',
    es: 'Valentina Shevchenko dejó vacante el título por una lesión en los ligamentos del hombro y la espalda, según su entrenador Pavel Fedotov. El UFC canceló la pelea prevista contra Natália Silva en UFC 332 y Wang Cong reemplazó a Shevchenko.',
  },
  "Lightweight/2018-04-07": {
    pt: "Após vencer Justin Gaethje no UFC 254, Khabib anunciou a aposentadoria. Seu pai, Abdulmanap, havia falecido, e Khabib disse que prometera à mãe que não voltaria a lutar sem o pai ao seu lado.",
    en: "After beating Justin Gaethje at UFC 254, Khabib retired. His father Abdulmanap had died, and Khabib said he had promised his mother he would not fight again without his father by his side.",
    fr: "Après sa victoire contre Justin Gaethje à l’UFC 254, Khabib a pris sa retraite. Après le décès de son père Abdulmanap, il avait promis à sa mère de ne plus combattre sans lui à ses côtés.",
    es: "Tras vencer a Justin Gaethje en UFC 254, Khabib anunció su retiro. Su padre Abdulmanap había fallecido y Khabib dijo que había prometido a su madre que no volvería a pelear sin él a su lado.",
  },
  "Heavyweight/1997-12-21": {
    pt: "Couture deixou o UFC após um impasse contratual e o título foi retirado.",
    en: "The UFC stripped Couture after he left amid a contract dispute.",
    fr: "L’UFC a retiré le titre à Couture après son départ sur fond de conflit contractuel.",
    es: "El UFC retiró el título a Couture tras su salida por una disputa contractual.",
  },
  "Heavyweight/1999-05-07": {
    pt: "Rutten deixou o título ao planejar descer de categoria. Lesões impediram seu retorno imediato.",
    en: "Rutten vacated the title while planning to move down a division. Injuries prevented an immediate return.",
    fr: "Rutten a rendu le titre en prévoyant de descendre de catégorie. Des blessures ont retardé son retour.",
    es: "Rutten dejó el título al planear bajar de categoría. Las lesiones impidieron su regreso inmediato.",
  },
  "Heavyweight/2002-03-22": {
    pt: "O UFC retirou o título de Barnett após um teste positivo para esteroides anabolizantes.",
    en: "Barnett was stripped after testing positive for anabolic steroids.",
    fr: "Le titre a été retiré à Barnett après un contrôle positif aux stéroïdes anabolisants.",
    es: "Barnett perdió el título tras dar positivo por esteroides anabólicos.",
  },
  "Heavyweight/2003-02-28": {
    pt: "Sylvia entregou o cinturão após testar positivo para esteroides anabolizantes.",
    en: "Sylvia relinquished the title after testing positive for anabolic steroids.",
    fr: "Sylvia a rendu le titre après un contrôle positif aux stéroïdes anabolisants.",
    es: "Sylvia entregó el título tras dar positivo por esteroides anabólicos.",
  },
  "Heavyweight/2004-06-19": {
    pt: "O UFC retirou o título de Mir após um acidente de moto que o impediu de defender o cinturão.",
    en: "Mir was stripped after a motorcycle crash kept him from defending the title.",
    fr: "Le titre a été retiré à Mir après un accident de moto qui l’a empêché de le défendre.",
    es: "Mir perdió el título después de que un accidente de moto le impidiera defenderlo.",
  },
  "Heavyweight/2021-03-27": {
    pt: "Ngannou e o UFC não chegaram a um novo acordo. Com a saída do atleta, o UFC deixou o título vago.",
    en: "Ngannou and the UFC did not reach a new deal. The UFC vacated the title when he left.",
    fr: "Ngannou et l’UFC n’ont pas trouvé de nouvel accord. Son départ a laissé le titre vacant.",
    es: "Ngannou y el UFC no llegaron a un nuevo acuerdo. Su salida dejó el título vacante.",
  },
  "Heavyweight/2023-03-04": {
    pt: "Jones se aposentou em junho de 2025. Tom Aspinall, então campeão interino, foi promovido a campeão linear.",
    en: "Jones retired in June 2025. Interim champion Tom Aspinall was promoted to undisputed champion.",
    fr: "Jones a pris sa retraite en juin 2025. Tom Aspinall, champion intérimaire, est devenu champion incontesté.",
    es: "Jones se retiró en junio de 2025. Tom Aspinall, campeón interino, fue ascendido a campeón indiscutido.",
  },
  "Light Heavyweight/1997-12-21": {
    pt: "Shamrock deixou o cinturão ao anunciar sua aposentadoria em 1999.",
    en: "Shamrock vacated the title when he announced his retirement in 1999.",
    fr: "Shamrock a rendu le titre en annonçant sa retraite en 1999.",
    es: "Shamrock dejó el título al anunciar su retiro en 1999.",
  },
  "Light Heavyweight/2011-03-19": {
    pt: "O UFC retirou o cinturão de Jones em 2015 após seu envolvimento em um acidente de trânsito do qual saiu sem prestar assistência.",
    en: "The UFC stripped Jones in 2015 after his involvement in a hit-and-run crash.",
    fr: "L’UFC a retiré le titre à Jones en 2015 après son implication dans un accident avec délit de fuite.",
    es: "El UFC retiró el título a Jones en 2015 tras su participación en un accidente de tránsito con fuga.",
  },
  "Light Heavyweight/2015-05-23": {
    pt: "Cormier deixou o título dos meio-pesados quando passou a defender o cinturão dos pesados.",
    en: "Cormier relinquished the light heavyweight title while continuing as heavyweight champion.",
    fr: "Cormier a rendu le titre des mi-lourds pour poursuivre son règne chez les lourds.",
    es: "Cormier dejó el título semipesado para continuar como campeón de peso pesado.",
  },
  "Light Heavyweight/2016-04-23": {
    pt: "Jones perdeu o cinturão interino após a suspensão por violar a política antidopagem do UFC.",
    en: "Jones was stripped of the interim title after a suspension for violating the UFC anti-doping policy.",
    fr: "Jones a perdu le titre intérimaire après une suspension pour violation de la politique antidopage de l’UFC.",
    es: "Jones perdió el título interino tras una suspensión por infringir la política antidopaje del UFC.",
  },
  "Middleweight/2002-01-11": {
    pt: "O reinado terminou quando Bustamante deixou o UFC para competir no PRIDE.",
    en: "Bustamante’s reign ended when he left the UFC to compete in PRIDE.",
    fr: "Le règne de Bustamante s’est terminé à son départ de l’UFC pour le PRIDE.",
    es: "El reinado de Bustamante terminó cuando dejó el UFC para competir en PRIDE.",
  },
  "Middleweight/2017-11-04": {
    pt: "St-Pierre deixou o cinturão após ser diagnosticado com colite ulcerativa. Robert Whittaker, campeão interino, foi promovido.",
    en: "St-Pierre vacated the belt after being diagnosed with ulcerative colitis. Interim champion Robert Whittaker was promoted.",
    fr: "St-Pierre a rendu le titre après un diagnostic de colite ulcéreuse. Robert Whittaker, champion intérimaire, a été promu.",
    es: "St-Pierre dejó el título tras un diagnóstico de colitis ulcerosa. Robert Whittaker, campeón interino, fue ascendido.",
  },
  "Welterweight/2004-01-31": {
    pt: "O UFC retirou o título de Penn após sua saída para lutar no K-1.",
    en: "The UFC stripped Penn after he left to fight in K-1.",
    fr: "L’UFC a retiré le titre à Penn après son départ pour le K-1.",
    es: "El UFC retiró el título a Penn tras su salida para luchar en K-1.",
  },
  "Welterweight/2008-04-19": {
    pt: "St-Pierre deixou o cinturão ao anunciar uma pausa por tempo indeterminado após o UFC 167.",
    en: "St-Pierre vacated the title after announcing an indefinite break following UFC 167.",
    fr: "St-Pierre a rendu le titre après avoir annoncé une pause indéfinie à la suite de l’UFC 167.",
    es: "St-Pierre dejó el título tras anunciar una pausa indefinida después de UFC 167.",
  },
  "Welterweight/2018-06-09": {
    pt: "Covington perdeu o título interino quando o UFC organizou a unificação no UFC 228 e ele não pôde lutar na data.",
    en: "Covington lost the interim title after he was unavailable for the UFC 228 unification bout.",
    fr: "Covington a perdu le titre intérimaire car il ne pouvait pas participer à l’unification à l’UFC 228.",
    es: "Covington perdió el título interino al no poder disputar la unificación en UFC 228.",
  },
  "Lightweight/2001-02-23": {
    pt: "Pulver deixou o UFC após um impasse na renovação do contrato, e o título ficou vago.",
    en: "Pulver left the UFC after contract renewal talks broke down, leaving the title vacant.",
    fr: "Pulver a quitté l’UFC après l’échec des négociations contractuelles, laissant le titre vacant.",
    es: "Pulver dejó el UFC tras fracasar la renovación de su contrato, dejando vacante el título.",
  },
  "Lightweight/2006-10-14": {
    pt: "O UFC retirou o título de Sherk após teste positivo para nandrolona.",
    en: "The UFC stripped Sherk after a positive test for nandrolone.",
    fr: "L’UFC a retiré le titre à Sherk après un contrôle positif à la nandrolone.",
    es: "El UFC retiró el título a Sherk tras un positivo por nandrolona.",
  },
  "Lightweight/2017-10-07": {
    pt: "Ferguson sofreu uma lesão no joelho e saiu da disputa do UFC 223. O UFC retirou seu título interino.",
    en: "Ferguson injured his knee and pulled out of UFC 223. The UFC stripped him of the interim title.",
    fr: "Ferguson s’est blessé au genou et a déclaré forfait pour l’UFC 223. L’UFC lui a retiré le titre intérimaire.",
    es: "Ferguson se lesionó la rodilla y quedó fuera de UFC 223. El UFC le retiró el título interino.",
  },
  "Featherweight/2015-12-12": {
    pt: "Após McGregor conquistar o cinturão do Peso Leve, o UFC promoveu José Aldo, então campeão interino, a campeão linear do Peso Pena.",
    en: "After McGregor won the lightweight belt, the UFC promoted interim champion José Aldo to undisputed featherweight champion.",
    fr: "Après le titre de McGregor chez les légers, l’UFC a promu José Aldo, champion intérimaire, champion incontesté des plumes.",
    es: "Tras ganar McGregor el título ligero, el UFC ascendió a José Aldo, campeón interino, a campeón indiscutido pluma.",
  },
  "Featherweight/2024-02-17": {
    pt: "Topuria deixou o cinturão do Peso Pena para subir ao Peso Leve.",
    en: "Topuria vacated the featherweight title to move up to lightweight.",
    fr: "Topuria a rendu le titre des poids plumes pour monter chez les poids légers.",
    es: "Topuria dejó el título pluma para subir a peso ligero.",
  },
  "Bantamweight/2010-12-16": {
    pt: "Lesões impediram Cruz de voltar para unificar o título. Renan Barão, campeão interino, foi promovido a campeão linear.",
    en: "Injuries kept Cruz from returning for a unification bout. Interim champion Renan Barão was promoted.",
    fr: "Des blessures ont empêché Cruz de revenir pour unifier le titre. Renan Barão, champion intérimaire, a été promu.",
    es: "Las lesiones impidieron el regreso de Cruz para unificar el título. Renan Barão, campeón interino, fue ascendido.",
  },
  "Bantamweight/2017-11-04": {
    pt: "Dillashaw deixou o cinturão após um resultado adverso em um teste antidopagem. A substância detectada foi EPO.",
    en: "Dillashaw relinquished the title after an adverse drug test. The substance detected was EPO.",
    fr: "Dillashaw a rendu le titre après un contrôle antidopage ayant détecté de l’EPO.",
    es: "Dillashaw dejó el título tras un control antidopaje que detectó EPO.",
  },
  "Women's Bantamweight/2022-07-30": {
    pt: "Nunes anunciou a aposentadoria após defender o título contra Irene Aldana no UFC 289.",
    en: "Nunes announced her retirement after defending the title against Irene Aldana at UFC 289.",
    fr: "Nunes a annoncé sa retraite après avoir défendu le titre contre Irene Aldana à l’UFC 289.",
    es: "Nunes anunció su retiro tras defender el título ante Irene Aldana en UFC 289.",
  },
  "Women's Flyweight/2017-12-01": {
    pt: "O UFC retirou o título de Montaño após sua internação durante o corte de peso para o UFC 228, quando a defesa contra Valentina Shevchenko foi cancelada.",
    en: "The UFC stripped Montaño after she was hospitalized during her UFC 228 weight cut and her defense against Valentina Shevchenko was canceled.",
    fr: "L’UFC a retiré le titre à Montaño après son hospitalisation pendant sa perte de poids pour l’UFC 228 et l’annulation de sa défense contre Valentina Shevchenko.",
    es: "El UFC retiró el título a Montaño tras su hospitalización durante el corte de peso para UFC 228 y la cancelación de su defensa ante Valentina Shevchenko.",
  },
  "Women's Strawweight/2022-11-12": {
    pt: 'Zhang Weili deixou o cinturão do Peso Palha para subir ao Peso Mosca e enfrentar Valentina Shevchenko no UFC 322.',
    en: 'Zhang Weili vacated the strawweight title to move up to flyweight and face Valentina Shevchenko at UFC 322.',
    fr: 'Zhang Weili a rendu le titre des poids pailles pour monter chez les poids mouches et affronter Valentina Shevchenko à l’UFC 322.',
    es: 'Zhang Weili dejó el título de peso paja para subir a peso mosca y enfrentar a Valentina Shevchenko en UFC 322.',
  },
  "Women's Featherweight/2017-02-11": {
    pt: "O UFC retirou o título de De Randamie após ela recusar a defesa contra Cris Cyborg.",
    en: "The UFC stripped De Randamie after she declined to defend against Cris Cyborg.",
    fr: "L’UFC a retiré le titre à De Randamie après son refus de défendre contre Cris Cyborg.",
    es: "El UFC retiró el título a De Randamie tras negarse a defenderlo ante Cris Cyborg.",
  },
  "Women's Featherweight/2018-12-29": {
    pt: "O reinado terminou quando Nunes anunciou a aposentadoria no UFC 289.",
    en: "The reign ended when Nunes announced her retirement at UFC 289.",
    fr: "Le règne a pris fin lorsque Nunes a annoncé sa retraite à l’UFC 289.",
    es: "El reinado terminó cuando Nunes anunció su retiro en UFC 289.",
  },
  'Bantamweight/2019-06-08': {
    pt: 'Cejudo anunciou a aposentadoria após defender o cinturão contra Dominick Cruz no UFC 249.',
    en: 'Cejudo announced his retirement after defending the title against Dominick Cruz at UFC 249.',
    fr: 'Cejudo a annoncé sa retraite après avoir défendu son titre contre Dominick Cruz à l’UFC 249.',
    es: 'Cejudo anunció su retiro tras defender el cinturón ante Dominick Cruz en UFC 249.',
  },
  'Flyweight/2018-08-04': {
    pt: 'Cejudo deixou o título do Peso Mosca para seguir no Peso Galo, onde também era campeão.',
    en: 'Cejudo relinquished the flyweight title to continue at bantamweight, where he also held the belt.',
    fr: 'Cejudo a rendu le titre des poids mouches pour poursuivre chez les poids coqs, où il était aussi champion.',
    es: 'Cejudo dejó el título mosca para seguir en peso gallo, donde también era campeón.',
  },
  'Lightweight/2022-10-22': {
    pt: 'Islam Makhachev deixou o cinturão do Peso Leve vago para subir ao Peso Meio-Médio.',
    en: 'Islam Makhachev vacated the lightweight title to move up to welterweight.',
    fr: 'Islam Makhachev a laissé le titre des poids légers vacant pour monter chez les poids mi-moyens.',
    es: 'Islam Makhachev dejó vacante el título de peso ligero para subir a peso wélter.',
  },
  'Lightweight/2021-05-15': {
    pt: 'Oliveira perdeu o título na balança ao exceder o limite do Peso Leve na pesagem oficial do UFC 274.',
    en: 'Oliveira lost the title on the scale after missing the lightweight limit at the official UFC 274 weigh-in.',
    fr: 'Oliveira a perdu le titre après avoir dépassé la limite des poids légers à la pesée officielle de l’UFC 274.',
    es: 'Oliveira perdió el título al superar el límite de peso ligero en el pesaje oficial de UFC 274.',
  },
  'Light Heavyweight/2022-06-12': {
    pt: 'Procházka deixou o cinturão vago após sofrer uma lesão no ombro.',
    en: 'Procházka vacated the title after suffering a shoulder injury.',
    fr: 'Procházka a laissé le titre vacant après une blessure à l’épaule.',
    es: 'Procházka dejó vacante el título tras sufrir una lesión en el hombro.',
  },
  'Light Heavyweight/2023-01-21': {
    pt: 'Hill deixou o cinturão vago após romper o tendão de Aquiles.',
    en: 'Hill vacated the title after rupturing his Achilles tendon.',
    fr: 'Hill a laissé le titre vacant après une rupture du tendon d’Achille.',
    es: 'Hill dejó vacante el título tras romperse el tendón de Aquiles.',
  },
}

const REIGN_CONTEXT_EVENT: Record<string, string> = {
  'Heavyweight/2025-06-21': 'https://www.ufc.com/event/ufc-321',
  'Bantamweight/2019-06-08': 'https://www.ufc.com/event/ufc-249',
  'Lightweight/2018-04-07': 'https://www.ufc.com/event/ufc-254',
  'Lightweight/2021-05-15': 'https://www.ufc.com/event/ufc-274',
  "Women's Bantamweight/2022-07-30": 'https://www.ufc.com/event/ufc-289',
  "Women's Strawweight/2022-11-12": 'https://www.ufc.com/event/ufc-322',
}

function reignEndContext(reign: TitleReign, lang: string) {
  if (reign.end_reason !== 'vacated' && reign.end_reason !== 'stripped') return null
  const context = REIGN_END_CONTEXT[`${reign.division}/${reign.date_won}`]
  return context ? pick(lang, context) : L(lang,
    'O registro do reinado não informa o motivo.',
    'The reign record gives no reason.',
    'Le registre du règne ne précise pas le motif.',
    'El registro del reinado no indica el motivo.')
}

/** How a reign was won, as the data words it ("def. Name", "promoted to champion"), in each language. */
const WON_HOW: Record<Exclude<UiLang, 'en'>, {
  undisputed: string
  champion: string
  awarded: string
  defeated: string
  interimChampion: string
  forInterim: string
  forUndisputed: string
}> = {
  pt: {
    undisputed: 'Promovido a campeão linear',
    champion: 'Promovido a campeão',
    awarded: 'Cinturão concedido',
    defeated: 'Venceu ',
    interimChampion: 'o campeão interino',
    forInterim: 'pelo cinturão interino',
    forUndisputed: 'pelo cinturão linear',
  },
  fr: {
    undisputed: 'Promu champion incontesté',
    champion: 'Promu champion',
    awarded: 'Titre attribué',
    defeated: 'Victoire contre ',
    interimChampion: 'le champion intérimaire',
    forInterim: 'pour le titre intérimaire',
    forUndisputed: 'pour le titre incontesté',
  },
  es: {
    undisputed: 'Ascendido a campeón indiscutido',
    champion: 'Ascendido a campeón',
    awarded: 'Título otorgado',
    defeated: 'Venció a ',
    interimChampion: 'el campeón interino',
    forInterim: 'por el título interino',
    forUndisputed: 'por el título indiscutido',
  },
}

function translateWonHow(wonHow: string | null | undefined, language: string | boolean): string | null {
  if (!wonHow) return null
  const lang = uiLang(language)
  if (lang === 'en') return wonHow
  const words = WON_HOW[lang]
  let text = wonHow.trim()
  if (/^promoted to undisputed champion$/i.test(text)) return words.undisputed
  if (/^promoted to champion$/i.test(text)) return words.champion
  if (/^awarded title$/i.test(text)) return words.awarded
  text = text.replace(/^def\.\s*/i, words.defeated)
  text = text.replace(/\binterim champion\b/i, words.interimChampion)
  text = text.replace(/\bfor interim title\b/i, words.forInterim)
  text = text.replace(/\bfor undisputed title\b/i, words.forUndisputed)
  return text
}

function DivisionStory({ reigns }: { reigns: TitleReign[] }) {
  const { i18n: { language: lang } } = useTranslation()
  const lookup = useFighterLookup()
  const dated = reigns.filter((reign) => reign.date_won)
    .sort((a, b) => (a.date_won ?? '').localeCompare(b.date_won ?? ''))
  const undisputed = dated.filter((reign) => reign.title_type === 'undisputed')
  const first = undisputed[0] ?? dated[0]
  if (!first) return null
  const longest = undisputed.reduce<TitleReign | undefined>((top, reign) =>
    (reign.days_held ?? 0) > (top?.days_held ?? 0) ? reign : top, undefined)
  const defenses = undisputed.reduce<TitleReign | undefined>((top, reign) =>
    reign.defenses_count > (top?.defenses_count ?? 0) ? reign : top, undefined)
  const milestones = dated.filter((reign) => reign.title_type === 'interim' || ['vacated', 'unified', 'stripped'].includes(reign.end_reason))
  const firstDate = formatFightDate(first.date_won, lang)
  const firstContext = [firstDate, first.event].filter(Boolean).join(' · ')
  const count = (number: number) => number.toLocaleString(localeTag(lang))

  return (
    <section className="space-y-2 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-3 sm:p-4">
      <h3 className="font-display text-xl font-extrabold">{L(lang, 'História da categoria', 'Division history', 'Histoire de la catégorie', 'Historia de la división')}</h3>
      <p className="text-sm">
        {L(lang, 'Primeiro campeão registrado', 'First champion on record', 'Premier champion enregistré', 'Primer campeón registrado')}{' '}
        <strong>{first.champion}</strong> <span className="text-[var(--muted)]">({firstContext})</span>
        {first.title_type === 'interim' ? <span className="text-[var(--muted)]"> · {L(lang, 'Interino', 'Interim', 'Intérimaire', 'Interino')}</span> : null}
      </p>
      {longest ? <p className="text-sm">{L(lang, 'Reinado linear mais longo', 'Longest undisputed reign', 'Plus long règne incontesté', 'Reinado indiscutido más largo')}{' '}<strong>{longest.champion}</strong> · {count(longest.days_held ?? 0)} {L(lang, 'dias', 'days', 'jours', 'días')}</p> : null}
      {defenses ? <p className="text-sm">{L(lang, 'Mais defesas em um reinado linear', 'Most defenses in one undisputed reign', 'Plus de défenses en un règne incontesté', 'Más defensas en un reinado indiscutido')}{' '}<strong>{defenses.champion}</strong> · {count(defenses.defenses_count)}</p> : null}
      {milestones.length ? (
        <details className="group overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)]">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-semibold hover:bg-[var(--panel-hover)] [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1">{L(lang, 'Interinos, unificações e outras mudanças', 'Interim titles, unifications and other changes', 'Titres intérimaires, unifications et autres changements', 'Títulos interinos, unificaciones y otros cambios')}</span>
            <span className="rounded-full bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-xs tabular-nums text-[var(--muted)]">{count(milestones.length)}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ul className="divide-y divide-[var(--rule)] border-t border-[var(--rule)]">
            {[...milestones].reverse().map((reign) => {
              const outcome = endReasonLabel(reign.end_reason, lang)
              const context = reignEndContext(reign, lang)
              return (
                <li key={JSON.stringify([reign.champion, reign.date_won, reign.title_type])} className="flex items-center gap-3 px-3 py-2">
                  <FighterAvatar name={reign.champion} imageUrl={lookup(reign.champion)?.image_url ?? null} className="h-9 w-9" />
                  <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <div>
                      <p className="text-sm font-semibold">{reign.champion}</p>
                      {reign.event ? <p className="text-xs text-[var(--muted)]">{reign.event}</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {reign.title_type === 'interim' ? (
                        <span className="rounded-sm border border-[var(--rule)] px-2 py-0.5 text-xs font-medium text-[var(--muted)]">
                          {L(lang, 'Reinado interino', 'Interim reign', 'Règne intérimaire', 'Reinado interino')}
                        </span>
                      ) : null}
                      {outcome ? <span className="rounded-sm bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-xs font-semibold">{outcome}</span> : null}
                    </div>
                    {context ? <p className="basis-full text-xs text-[var(--muted)]">{context}</p> : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </details>
      ) : null}
    </section>
  )
}

function DivisionHistory({ division, reigns }: { division: string; reigns: TitleReign[] }) {
  const { i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const openProfile = useContext(OpenProfileContext)
  const history = useMemo(
    () => reigns.filter((reign) => reign.division === division).sort((a, b) => (b.date_won ?? '').localeCompare(a.date_won ?? '')),
    [reigns, division],
  )
  if (!history.length) return null

  const panelId = `history-${division.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  const holders = new Set(history.map((reign) => reign.champion)).size
  const divisionLabel = getDivisionName(division, i18n.language)

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${divisionLabel} ${L(i18n.language, 'histórico de campeões', 'title history', 'historique des titres', 'historial de campeones')}`}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border-t border-[var(--rule)] px-1 text-left text-xs font-semibold hover:bg-[var(--panel-hover)]"
      >
        <span>
          {L(i18n.language, 'Histórico de campeões', 'Title history', 'Historique des titres', 'Historial de campeones')}
          <span className="block font-normal text-[var(--muted)]">
            {history.length} {history.length === 1 ? L(i18n.language, 'reinado', 'reign', 'règne', 'reinado') : L(i18n.language, 'reinados', 'reigns', 'règnes', 'reinados')} · {holders} {holders === 1 ? L(i18n.language, 'campeão', 'champion', 'champion', 'campeón') : L(i18n.language, 'campeões', 'champions', 'champions', 'campeones')}
          </span>
        </span>
        <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open ? (
        <section id={panelId} aria-label={L(i18n.language, `${divisionLabel}: todos os campeões`, `${divisionLabel}: every champion`, `${divisionLabel} : tous les champions`, `${divisionLabel}: todos los campeones`)} className="fade-up mt-2 min-w-0 border-t-[3px] border-[var(--ink)]">
          <ol>
            {history.map((reign) => (
              <ReignRow key={`${reign.date_won}-${reign.champion}-${reign.title_type}`} reign={reign} onOpen={openProfile} />
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  )
}

function ReignRow({ reign, onOpen }: { reign: TitleReign; onOpen: (name: string) => void }) {
  const { i18n } = useTranslation()
  const date = formatFightDate(reign.date_won, i18n.language)
  const interim = reign.title_type === 'interim'
  const held = reign.days_held != null ? `${reign.days_held.toLocaleString(localeTag(i18n.language))} ${L(i18n.language, 'dias', 'days', 'jours', 'días')}` : null
  const defenses = `${reign.defenses_count} ${reign.defenses_count === 1 ? L(i18n.language, 'defesa', 'defense', 'défense', 'defensa') : L(i18n.language, 'defesas', 'defenses', 'défenses', 'defensas')}`
  const ended = reign.is_current ? L(i18n.language, 'Campeão atual', 'Current champion', 'Champion actuel', 'Campeón actual') : endReasonLabel(reign.end_reason, i18n.language)
  const context = reignEndContext(reign, i18n.language)

  return (
    <li className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-2.5 border-l-2 border-[var(--rule)] py-1.5 pl-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)] sm:gap-x-3.5">
      <div className="pt-0.5">
        <p className="type-display text-lg leading-none text-[var(--text-main)] sm:text-xl">{reign.date_won?.slice(0, 4) ?? '—'}</p>
        <p className="theme-muted mt-0.5 text-label font-semibold leading-tight">{date?.replace(/,\s*\d{4}$/, '')}</p>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button
            type="button"
            onClick={() => onOpen(reign.champion)}
            className="min-w-0 break-words text-left text-sm font-bold text-[var(--text-main)] underline-offset-2 hover:underline"
          >
            {reign.champion}
          </button>
          {reign.is_current ? (
            <span className="bg-[var(--gold-fill)] px-1.5 py-0.5 text-label font-bold text-[#10151d]">
              {L(i18n.language, 'Atual', 'Current', 'Actuel', 'Actual')}
            </span>
          ) : null}
          {interim ? (
            <span className="border border-[var(--rule)] px-1.5 py-0.5 text-label font-bold text-[var(--text-main)]">
              {L(i18n.language, 'Interino', 'Interim', 'Intérimaire', 'Interino')}
            </span>
          ) : null}
          {reign.fighter_reign_index > 1 ? (
            <span className="theme-muted text-label font-bold">
              {ordinal(reign.fighter_reign_index, i18n.language)} {L(i18n.language, 'reinado', 'reign', 'règne', 'reinado')}
            </span>
          ) : null}
        </div>
        <p className="theme-muted mt-0.5 text-label leading-4">
          {[translateWonHow(reign.won_how, i18n.language), reign.event].filter(Boolean).join(' · ') || L(i18n.language, 'Conquista do cinturão', 'Title win', 'Conquête du titre', 'Conquista del título')}
        </p>
        <p className="theme-muted text-label leading-4">
          {[held, defenses, ended].filter(Boolean).join(' · ')}
        </p>
        {context ? <p className="mt-1 text-xs text-[var(--muted)]">{context}</p> : null}
      </div>
    </li>
  )
}

function GreatestChampionsSection({ champions }: { champions: ChampionSummary[] }) {
  const { t, i18n } = useTranslation()
  const openProfile = useContext(OpenProfileContext)
  const { fighters } = useFighters()
  const { imageByName } = useFighterImages()
  const profileByName = useMemo(() => new Map(fighters.map((fighter) => [normalizeFighterName(fighter.name), fighter])), [fighters])

  return (
    <section>
      <div className="mb-2 flex items-center gap-2 px-1">
        <Shield className="h-4 w-4 text-[var(--ink)]" />
        <h2 className="broadcast-label text-xs text-[var(--text-main)]">{t('champions.greatest')}</h2>
        <span className="theme-muted text-xs">
          {L(i18n.language, 'por tempo total como campeão', 'by total time as champion', 'par temps total en tant que champion', 'por tiempo total como campeón')}
        </span>
      </div>

      <div className="grid gap-1.5 lg:grid-cols-2 lg:gap-2.5">
        {champions.map((champion, index) => (
          <CompactChampionCard
            key={champion.champion}
            name={champion.champion}
            imageUrl={getFighterImageUrl(champion.champion, imageByName, profileByName.get(normalizeFighterName(champion.champion))?.image_url)}
            badge={<RankBadge rank={index + 1} goat={index === 0} />}
            subtitle={champion.divisions.map((div) => getDivisionName(div, i18n.language)).join(' · ')}
            current={champion.is_current_champion}
            womens={champion.divisions.some((division) => division.startsWith("Women"))}
            stats={[
              { label: L(i18n.language, 'Dias', 'Days', 'Jours', 'Días'), value: champion.total_days_as_champion.toLocaleString(localeTag(i18n.language)) },
              { label: L(i18n.language, 'Defesas', 'Defenses', 'Défenses', 'Defensas'), value: String(champion.total_defenses) },
              { label: L(i18n.language, 'Reinados', 'Reigns', 'Règnes', 'Reinados'), value: String(champion.total_reigns) },
            ]}
            onClick={() => openProfile(champion.champion)}
            ariaLabel={L(i18n.language, `${champion.champion}, ver perfil`, `${champion.champion}, view profile`, `${champion.champion}, voir le profil`, `${champion.champion}, ver perfil`)}
          />
        ))}
      </div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-[48px] text-right">
      <p className="data-value text-sm sm:text-base font-bold text-[var(--text-main)] leading-none">{value}</p>
      <p className="broadcast-label text-label text-[var(--text-muted)] mt-0.5 whitespace-nowrap">{label}</p>
    </div>
  )
}

const RECORD_LABELS_PT: Record<string, string> = {
  most_defenses_single_reign: 'Mais defesas em um único reinado',
  longest_reign: 'Reinado mais longo',
  most_cumulative_defenses: 'Mais defesas de cinturão na carreira',
  most_title_reigns: 'Mais vezes campeão',
  multi_division_champions: 'Campeões em mais de uma categoria',
  shortest_reign: 'Reinado mais curto',
  most_times_stripped: 'Mais títulos perdidos fora do octógono (destituído)',
  most_title_losses: 'Mais derrotas em disputas de cinturão',
}

const RECORD_UNITS_PT: Record<string, string> = {
  defenses: 'defesas',
  days: 'dias',
  reigns: 'reinados',
  divisions: 'categorias',
  times: 'vezes',
}

const RECORD_LABELS_FR: Record<string, string> = {
  most_defenses_single_reign: 'Plus de défenses sur un seul règne',
  longest_reign: 'Règne le plus long',
  most_cumulative_defenses: 'Plus de défenses de titre en carrière',
  most_title_reigns: 'Plus de règnes',
  multi_division_champions: 'Champions dans plusieurs catégories',
  shortest_reign: 'Règne le plus court',
  most_times_stripped: 'Plus de titres retirés hors de l’octogone',
  most_title_losses: 'Plus de défaites en combat de titre',
}

const RECORD_UNITS_FR: Record<string, string> = {
  defenses: 'défenses',
  days: 'jours',
  reigns: 'règnes',
  divisions: 'catégories',
  times: 'fois',
}

const RECORD_LABELS_ES: Record<string, string> = {
  most_defenses_single_reign: 'Más defensas en un solo reinado',
  longest_reign: 'Reinado más largo',
  most_cumulative_defenses: 'Más defensas del título en la carrera',
  most_title_reigns: 'Más reinados como campeón',
  multi_division_champions: 'Campeones en más de una división',
  shortest_reign: 'Reinado más corto',
  most_times_stripped: 'Más títulos retirados fuera del octágono',
  most_title_losses: 'Más derrotas en peleas por el título',
}

const RECORD_UNITS_ES: Record<string, string> = {
  defenses: 'defensas',
  days: 'días',
  reigns: 'reinados',
  divisions: 'divisiones',
  times: 'veces',
}

function getRecordCategoryLabel(category: RecordCategory, language: string | boolean): string {
  const lang = uiLang(language)
  if (lang === 'pt') return RECORD_LABELS_PT[category.key] ?? category.label
  if (lang === 'fr') return RECORD_LABELS_FR[category.key] ?? category.label
  if (lang === 'es') return RECORD_LABELS_ES[category.key] ?? category.label
  return category.label
}

function getRecordUnit(unit: string, language: string | boolean): string {
  const lang = uiLang(language)
  if (lang === 'pt') return RECORD_UNITS_PT[unit] ?? unit
  if (lang === 'fr') return RECORD_UNITS_FR[unit] ?? unit
  if (lang === 'es') return RECORD_UNITS_ES[unit] ?? unit
  return unit
}

const recordColumns = 'grid grid-cols-[1.75rem_minmax(0,1fr)_auto_1rem] items-center gap-2 px-2 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto_1rem] sm:gap-3 sm:px-4'

function RecordCard({ category }: { category: RecordCategory }) {
  const { i18n } = useTranslation()
  const lookup = useFighterLookup()
  const Icon = category.kind === 'positive' ? Flame : ThumbsDown
  const [open, setOpen] = useState(false)
  const panelId = `record-${category.key}`
  const label = getRecordCategoryLabel(category, i18n.language)

  return (
    <section className="surface-card overflow-hidden rounded-[var(--radius-card)]">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left transition duration-150 hover:bg-[var(--bg-surface-subtle)] sm:px-4"
      >
        <Icon className={`h-4 w-4 shrink-0 ${category.kind === 'positive' ? 'text-[var(--ink)]' : 'text-[var(--text-muted)]'}`} />
        <h3 className="broadcast-label text-xs text-[var(--text-main)]">{label}</h3>
        <span className="theme-muted text-xs">({category.entries.length})</span>
        <ChevronDown className={`theme-muted ml-auto h-4 w-4 shrink-0 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open ? (
        <div id={panelId} className="border-t border-[var(--line-soft)]">
          {category.entries.length ? (
            <>
              <div aria-hidden="true" className={`${recordColumns} border-b border-[var(--rule)] bg-[var(--bg-surface-subtle)] py-2 text-xs font-semibold text-[var(--muted)]`}>
                <span className="text-center">{L(i18n.language, 'Pos.', 'Rank', 'Rang', 'Pos.')}</span>
                <span>{L(i18n.language, 'Lutador', 'Fighter', 'Athlète', 'Peleador')}</span>
                <span className="text-right">{L(i18n.language, 'Marca', 'Record', 'Record', 'Marca')}</span>
              </div>
              <ol className="divide-y divide-[var(--rule)]">
                {category.entries.map((entry) => (
                  <li key={`${entry.rank}-${entry.champion}`}>
                    <RecordRow entry={entry} unit={getRecordUnit(category.unit, i18n.language)} imageUrl={lookup(entry.champion)?.image_url ?? null} />
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="p-3 text-sm text-[var(--text-muted)]">{L(i18n.language, 'Nenhum registro nesta categoria.', 'No entries in this category.', 'Aucune entrée dans cette catégorie.', 'No hay registros en esta categoría.')}</p>
          )}
        </div>
      ) : null}
    </section>
  )
}

function RecordRow({ entry, unit, imageUrl }: { entry: RecordCategory['entries'][number]; unit: string; imageUrl: string | null }) {
  const { i18n } = useTranslation()
  const openProfile = useContext(OpenProfileContext)
  const divisionLabel = entry.division ? getDivisionName(entry.division, i18n.language) : null
  const formattedValue = typeof entry.value === 'number' ? entry.value.toLocaleString(localeTag(i18n.language)) : entry.value

  return (
    <button
      type="button"
      onClick={() => openProfile(entry.champion)}
      aria-label={L(i18n.language, `${entry.champion}, ${entry.rank}º lugar. Ver perfil`, `${entry.champion}, rank ${entry.rank}. View profile`, `${entry.champion}, rang ${entry.rank}. Voir le profil`, `${entry.champion}, puesto ${entry.rank}. Ver perfil`)}
      className={`${recordColumns} w-full cursor-pointer py-2.5 text-left transition-colors hover:bg-[var(--panel-hover)] focus-visible:bg-[var(--panel-hover)] focus-visible:outline focus-visible:-outline-offset-2`}
    >
      <span className="text-center text-sm font-semibold tabular-nums text-[var(--muted)]">{entry.rank}</span>
      <span className="flex min-w-0 items-center gap-2 sm:gap-3">
        <FighterAvatar name={entry.champion} imageUrl={imageUrl} className="h-9 w-9 sm:h-10 sm:w-10" />
        <span className="min-w-0">
          <span className="block break-words text-sm font-semibold leading-tight">{entry.champion}</span>
          {divisionLabel ? <span className="block text-xs text-[var(--muted)]">{divisionLabel}</span> : null}
        </span>
      </span>
      <span className="text-right text-sm font-bold tabular-nums">
        {formattedValue} <span className="text-xs font-normal text-[var(--muted)]">{unit}</span>
      </span>
      <ChevronRight className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
    </button>
  )
}

function MultiDivisionSection({ category }: { category: RecordCategory }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const { fighters } = useFighters()
  const { imageByName } = useFighterImages()
  const openProfile = useContext(OpenProfileContext)
  const profileByName = useMemo(() => new Map(fighters.map((fighter) => [normalizeFighterName(fighter.name), fighter])), [fighters])
  const [name, setName] = useState(category.entries[0]?.champion ?? '')
  const selected = category.entries.find((entry) => entry.champion === name) ?? category.entries[0]
  const label = L(lang, 'Selecionar atleta', 'Select a fighter', 'Choisir un athlète', 'Seleccionar atleta')
  if (!selected) return null

  const divisions = (selected.division ?? '').split(', ').filter(Boolean).map((division) => getDivisionName(division, lang))
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[12rem_minmax(0,1fr)]">
      <select aria-label={label} value={selected.champion} onChange={(event) => setName(event.target.value)} className="soft-input min-h-11 w-full min-w-0 px-3 text-sm md:hidden">
        {category.entries.map((entry) => <option key={entry.champion}>{entry.champion}</option>)}
      </select>
      <ul aria-label={label} className="hidden gap-1 rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)] p-2 md:grid md:grid-cols-3 xl:grid-cols-1">
        {category.entries.map((entry) => {
          const profile = profileByName.get(normalizeFighterName(entry.champion))
          return (
            <li key={entry.champion}>
              <button
                type="button"
                aria-pressed={entry === selected}
                aria-label={L(lang, `${entry.champion}, ver disputas de cinturão`, `${entry.champion}, view title fights`, `${entry.champion}, voir les combats de titre`, `${entry.champion}, ver peleas por el título`)}
                onClick={() => setName(entry.champion)}
                className={`flex min-h-11 w-full items-center gap-2 rounded-sm p-2 text-left text-sm ${entry === selected ? 'bg-[var(--brand-wash)] font-bold' : 'hover:bg-[var(--panel-hover)]'}`}
              >
                <FighterAvatar name={entry.champion} imageUrl={getFighterImageUrl(entry.champion, imageByName, profile?.image_url)} className="h-8 w-8 shrink-0 rounded-sm" />
                <span>{entry.champion}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <section className="min-w-0 space-y-3" aria-label={selected.champion}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-2xl font-extrabold">{selected.champion}</h3>
            {divisions.length ? <p className="text-sm text-[var(--muted)]">{divisions.join(' · ')}</p> : null}
          </div>
          <button type="button" onClick={() => openProfile(selected.champion)} className="ghost-action min-h-11 px-3 text-sm">
            {L(lang, 'Ver perfil', 'View profile', 'Voir le profil', 'Ver perfil')}
          </button>
        </div>
        <ChampionTimeline fights={selected.title_fights ?? []} />
      </section>
    </div>
  )
}

const TITLE_RESULTS: Record<TitleFight['result'], ByLang<string>> = {
  win: { en: 'Win', pt: 'Vitória', fr: 'Victoire', es: 'Victoria' },
  loss: { en: 'Loss', pt: 'Derrota', fr: 'Défaite', es: 'Derrota' },
  draw: { en: 'Draw', pt: 'Empate', fr: 'Nul', es: 'Empate' },
  no_contest: { en: 'No contest', pt: 'Sem resultado', fr: 'Sans décision', es: 'Sin resultado' },
}

/** The wording of a title fight's role ("Won title", "Title defense #3", ...) in each language. */
const FIGHT_ROLES: Record<Exclude<UiLang, 'en'>, {
  wonInterim: string
  won: string
  defense: (number: string) => string
  defended: string
  lost: string
  challengeLost: string
  titleFightWin: string
  draw: string
  noContest: string
}> = {
  pt: {
    wonInterim: 'Conquistou o cinturão interino',
    won: 'Conquistou o cinturão',
    defense: (num) => `Defendeu o cinturão · ${num}ª defesa`,
    defended: 'Defendeu o cinturão',
    lost: 'Perdeu o cinturão',
    challengeLost: 'Derrota em disputa de cinturão',
    titleFightWin: 'Vitória em disputa de cinturão',
    draw: 'Empate em disputa de cinturão',
    noContest: 'Sem resultado em disputa de cinturão',
  },
  fr: {
    wonInterim: 'A remporté la ceinture intérimaire',
    won: 'A remporté la ceinture',
    defense: (num) => `Titre défendu · défense n°${num}`,
    defended: 'Titre défendu',
    lost: 'A perdu la ceinture',
    challengeLost: 'Défaite en combat de titre',
    titleFightWin: 'Victoire en combat de titre',
    draw: 'Nul en combat de titre',
    noContest: 'Sans décision en combat de titre',
  },
  es: {
    wonInterim: 'Ganó el cinturón interino',
    won: 'Ganó el cinturón',
    defense: (num) => `Defendió el título · defensa n.º ${num}`,
    defended: 'Defendió el título',
    lost: 'Perdió el cinturón',
    challengeLost: 'Derrota en pelea por el título',
    titleFightWin: 'Victoria en pelea por el título',
    draw: 'Empate en pelea por el título',
    noContest: 'Sin resultado en pelea por el título',
  },
}

function translateFightRole(label: string, language: string | boolean): string {
  const lang = uiLang(language)
  if (lang === 'en') return label
  const words = FIGHT_ROLES[lang]
  const lower = label.toLowerCase().trim()
  if (lower === 'won interim title' || (lower.includes('interim') && lower.includes('won'))) return words.wonInterim
  if (lower === 'won title' || lower.includes('won undisputed') || (lower.includes('won') && !lower.includes('interim'))) return words.won
  if (lower.startsWith('title defense #')) return words.defense(label.replace(/^[^\d]+/, ''))
  if (lower.includes('defended') || lower.includes('title defense')) return words.defended
  if (lower === 'lost title' || lower.includes('lost title') || lower.includes('lost undisputed')) return words.lost
  if (lower.includes('title shot, lost') || lower.includes('challenged')) return words.challengeLost
  if (lower === 'title fight win') return words.titleFightWin
  if (lower.includes('draw')) return words.draw
  if (lower.includes('no contest')) return words.noContest
  return label
}

function translateMethod(method: string | null | undefined, language: string | boolean): string | null {
  if (!method) return null
  const lang = uiLang(language)
  if (lang === 'en') return method
  const words = METHOD_WORDS[lang]
  const m = method.trim()
  const lower = m.toLowerCase()
  if (lower.startsWith('ko') || lower.startsWith('tko') || lower.includes('ko/tko')) return lang === 'pt' ? 'Nocaute / TKO' : lang === 'es' ? 'Nocaut / TKO' : 'KO/TKO'
  if (lower.startsWith('sub')) {
    const detail = m.replace(/^submission\s*/i, '').trim().replace(/^\(/, '').replace(/\)$/, '').trim()
    return detail ? `${words.submission} (${translateTechnique(detail, language)})` : words.submission
  }
  if (lower.includes('unanimous') || /^u-dec$/i.test(m)) return words.unanimous
  if (lower.includes('split') || /^s-dec$/i.test(m)) return words.split
  if (lower.includes('majority') || /^m-dec$/i.test(m)) return words.majority
  if (lower.includes('decision') || /^dec$/i.test(m)) return words.decision
  if (lower.includes('disqualification') || /^dq$/i.test(m)) return words.disqualification
  if (lower.includes('no contest') || /^nc$/i.test(m)) return words.noContest
  return method
}

function ChampionTimeline({ fights }: { fights: TitleFight[] }) {
  const { i18n: { language: lang } } = useTranslation()
  if (!fights.length) {
    return <p className="text-sm text-[var(--muted)]">{L(lang, 'Nenhuma disputa de cinturão encontrada no histórico.', 'No title fights found in the fight history.', 'Aucun combat de titre dans l’historique.', 'No se encontraron peleas por el título en el historial.')}</p>
  }

  const stats = [
    { label: L(lang, 'Disputas', 'Title fights', 'Combats de titre', 'Peleas por el título'), value: fights.length },
    { label: L(lang, 'Cinturões conquistados', 'Belts won', 'Ceintures gagnées', 'Cinturones ganados'), value: fights.filter((fight) => fight.role === 'won_title').length },
    { label: L(lang, 'Defesas', 'Defenses', 'Défenses', 'Defensas'), value: fights.filter((fight) => fight.role === 'defense').length },
    { label: L(lang, 'Derrotas', 'Losses', 'Défaites', 'Derrotas'), value: fights.filter((fight) => fight.result === 'loss').length },
  ]
  const ordered = [...fights].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))

  return (
    <div className="space-y-4">
      <dl className="flex flex-wrap gap-x-4 gap-y-2 border-y border-[var(--rule)] py-3 text-sm">
        {stats.map(({ label, value }) => (
          <div key={label} className="flex items-baseline gap-1">
            <dt className="order-2 text-[var(--muted)]">{label}</dt>
            <dd className="font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <ol className="divide-y divide-[var(--rule)] overflow-hidden rounded-[var(--radius-card)] border border-[var(--rule)] bg-[var(--panel)]">
        {ordered.map((fight) => <TitleFightRow key={`${fight.date}-${fight.event}-${fight.opponent}`} fight={fight} />)}
      </ol>
    </div>
  )
}

function TitleFightRow({ fight, fighter, reigns = [], defendingChampion }: { fight: TitleFight; fighter?: string; reigns?: TitleReign[]; defendingChampion?: string }) {
  const { t, i18n: { language: lang } } = useTranslation()
  const date = formatFightDate(fight.date, lang)
  const division = fight.division
    ? getDivisionName(fight.division, lang)
    : L(lang, 'Categoria não informada', 'Division unavailable', 'Catégorie inconnue', 'División no disponible')
  const isDraw = fight.result === 'draw'
  const noContest = fight.result === 'no_contest'
  const aspinallGane = noContest && fight.source_url?.endsWith('/fight-details/6390c8e74630473e')
  const showNeutralBadge = isDraw || noContest
  const method = isDraw && /majority|^M-DEC$/i.test(fight.method ?? '')
    ? L(lang, 'Empate majoritário', 'Majority draw', 'Égalité majoritaire', 'Empate mayoritario')
    : translateMethod(fight.method, lang)
  const details = [noContest ? null : method, fight.round ? `R${fight.round}` : null].filter(Boolean)
  const fightDate = Date.parse(fight.date ?? '')
  const holders = isDraw && fighter ? reigns.filter((entry) => {
    const start = Date.parse(entry.date_won ?? '')
    const end = start + (entry.days_held ?? 0) * 86_400_000
    const champion = normalizeFighterName(entry.champion)
    return start < fightDate && fightDate < end &&
      [fighter, fight.opponent].some((name) => normalizeFighterName(name) === champion)
  }) : []
  const retainedBy = holders.length === 1 ? holders[0].champion : null
  const ResultIcon = fight.result === 'win' ? Check : fight.result === 'loss' ? X : Minus
  const resultTone = fight.result === 'win'
    ? 'text-[var(--positive)]'
    : fight.result === 'loss' ? 'text-[var(--error)]' : 'text-[var(--muted)]'
  // Reign records may use the venue's local date while the fight record uses the broadcast date.
  const reign = fight.result === 'win' && fighter ? reigns.find((entry) =>
    normalizeFighterName(entry.champion) === normalizeFighterName(fighter) &&
    (fight.title_type == null || entry.title_type === fight.title_type) &&
    (entry.date_won === fight.date || Boolean(entry.event && (entry.event === fight.event || fight.event?.startsWith(`${entry.event}:`)) &&
      Math.abs(Date.parse(entry.date_won ?? '') - fightDate) <= 86_400_000)),
  ) : undefined
  const inaugural = Boolean(reign?.date_won && reign.title_type === 'undisputed' &&
    !reigns.some((entry) => entry.title_type === 'undisputed' && entry.date_won && entry.date_won < (reign.date_won ?? '')))
  const reignStart = reign?.date_won
  const previousReign = reignStart ? reigns.filter((entry) =>
    entry.title_type === reign?.title_type && entry.date_won && entry.date_won < reignStart,
  ).sort((a, b) => (b.date_won ?? '').localeCompare(a.date_won ?? ''))[0] : undefined
  const vacant = reign?.title_type === 'undisputed' && previousReign &&
    (previousReign.end_reason === 'vacated' || previousReign.end_reason === 'stripped') ? previousReign : null
  const vacancyEvent = vacant ? REIGN_CONTEXT_EVENT[`${vacant.division}/${vacant.date_won}`] : undefined
  const wonTitle = Boolean(reign) || fight.role === 'won_title'
  const milestoneTone = wonTitle
    ? 'rounded-sm bg-[var(--gold-fill)] px-1.5 text-[#10151d]'
    : fight.role === 'lost_title' || fight.role === 'defense' ? resultTone : 'text-[var(--muted)]'

  const roleLabel = translateFightRole(reign ? (reign.title_type === 'interim' ? 'Won interim title' : 'Won title') : fight.label, lang)
  const divisionOutcome = fighter && fight.role === 'challenge' && fight.result === 'loss'
    ? L(lang, `${fight.opponent} venceu a disputa`, `${fight.opponent} won the bout`, `${fight.opponent} a remporté le combat`, `${fight.opponent} ganó la pelea`)
    : null
  const action = wonTitle || fight.role === 'lost_title' || fight.role === 'defense'
  const namedRole = fighter && action
    ? `${fighter} ${fight.role === 'defense' && uiLang(lang) === 'en'
      ? roleLabel.replace(/^Title defense/i, 'successfully defended the title')
      : roleLabel.charAt(0).toLocaleLowerCase(localeTag(lang)) + roleLabel.slice(1)}`
    : roleLabel

  const unified = fight.role === 'defense' && fighter && fight.event && reigns.some((entry) =>
    entry.title_type === 'undisputed' && normalizeFighterName(entry.champion) === normalizeFighterName(fighter) &&
    entry.defenses_detail?.split(';').some((detail) => {
      const match = detail.trim().match(/^def\. interim champion (.+?) at (.+?) on /i)
      return Boolean(match && normalizeFighterName(match[1]) === normalizeFighterName(fight.opponent) &&
        (fight.event === match[2] || fight.event?.startsWith(`${match[2]}:`)))
    }),
  )
  const ufc223 = fighter && fight.source_url?.endsWith('/fight-details/eab7b76e177e1903')
  const vacancyContext = ufc223 ? L(lang,
    'Tony Ferguson lesionou o joelho, saiu do UFC 223 e perdeu o cinturão interino por decisão do UFC. Com o título linear de Conor McGregor retirado, Khabib enfrentou Al Iaquinta pelo cinturão vago. Iaquinta pesou 155,2 lb, acima do limite de 155 lb para a disputa. Só Khabib podia conquistar o título.',
    'Tony Ferguson injured his knee, pulled out of UFC 223 and was stripped of the interim belt. The UFC also stripped Conor McGregor of the undisputed title, leaving it vacant for Khabib vs. Al Iaquinta. Iaquinta weighed 155.2 lb, above the 155 lb title limit. Only Khabib could win the belt.',
    'Tony Ferguson, blessé au genou, a déclaré forfait pour l’UFC 223 et perdu son titre intérimaire sur décision de l’UFC. Le titre de Conor McGregor a aussi été retiré. Iaquinta pesait 155,2 lb pour une limite de 155 lb. Seul Khabib pouvait remporter le titre vacant.',
    'Tony Ferguson se lesionó la rodilla, salió de UFC 223 y el UFC le retiró el título interino. El título indiscutido de Conor McGregor también quedó vacante. Iaquinta pesó 155,2 lb, por encima del límite de 155 lb. Solo Khabib podía conquistar el cinturón.')
    : null
  const illegalKnee = fight.source_url?.endsWith('/fight-details/15c9cb5f9320c555') && fighter
    ? L(lang,
      'Petr Yan foi desclassificado por uma joelhada ilegal, e Aljamain Sterling conquistou o cinturão.',
      'Petr Yan was disqualified for an illegal knee, and Aljamain Sterling won the title.',
      'Petr Yan a été disqualifié pour un coup de genou illégal, et Aljamain Sterling a remporté le titre.',
      'Petr Yan fue descalificado por un rodillazo ilegal y Aljamain Sterling ganó el cinturón.')
    : null
  const championAtStart = defendingChampion ?? retainedBy ?? (aspinallGane ? 'Tom Aspinall' : null)
  const matchup = fighter && championAtStart && normalizeFighterName(championAtStart) !== normalizeFighterName(fighter)
    ? `${championAtStart} vs. ${fighter}`
    : fighter ? `${fighter} vs. ${fight.opponent}` : fight.opponent
  const source = fight.source_url && /^https?:\/\//i.test(fight.source_url) ? fight.source_url : null

  return (
    <li className="space-y-2 px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-bold">{matchup}</span>
          <span className="rounded-sm border border-[var(--rule)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-sm font-semibold">{division}</span>
        </div>
        {!showNeutralBadge && !fighter ? (
          <span className={`inline-flex items-center gap-1 text-sm font-bold ${resultTone}`}>
            <ResultIcon className="h-4 w-4" aria-hidden="true" />
            {pick(lang, TITLE_RESULTS[fight.result])}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {showNeutralBadge ? (
          <span className="inline-flex items-center gap-1 rounded-sm border border-[var(--rule)] bg-[var(--brand-wash)] px-2 py-1 font-bold text-[var(--blue-text)]">
            <Minus className="h-4 w-4" aria-hidden="true" />
            {pick(lang, TITLE_RESULTS[fight.result])}
          </span>
        ) : null}
        {!showNeutralBadge || retainedBy ? <span className={`font-semibold ${milestoneTone}`}>
          {retainedBy ? L(lang, `${retainedBy} manteve o cinturão`, `${retainedBy} retained the title`, `${retainedBy} a conservé la ceinture`, `${retainedBy} retuvo el cinturón`) : divisionOutcome ?? namedRole}
        </span> : null}
        {unified ? (
          <span className="rounded-sm bg-[var(--brand-wash)] px-2 py-0.5 text-xs font-bold text-[var(--blue-text)]">
            {L(lang, 'Unificou o cinturão', 'Unified the title', 'A unifié le titre', 'Unificó el título')}
          </span>
        ) : null}
        {inaugural ? (
          <span className="text-sm font-semibold">{L(lang, 'Disputa inaugural', 'Inaugural title fight', 'Combat inaugural', 'Disputa inaugural')}</span>
        ) : null}
        {aspinallGane ? (
          <span className="text-sm font-semibold">{L(lang, 'Cinturão linear dos Pesados', 'Undisputed heavyweight title', 'Titre incontesté des poids lourds', 'Título indiscutido de peso pesado')}</span>
        ) : null}
        {vacant || ufc223 ? (
          <span className="rounded-sm border border-[var(--rule)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-xs font-semibold">
            {L(lang, 'Cinturão vago', 'Vacant title', 'Titre vacant', 'Título vacante')}
          </span>
        ) : null}
        {fighter && !vacant && fight.role === 'won_title' && fight.title_type !== 'interim' && defendingChampion && defendingChampion !== fighter ? (
          <span className="text-xs text-[var(--muted)]">
            {L(lang, `${defendingChampion} perdeu o cinturão`, `${defendingChampion} lost the title`, `${defendingChampion} a perdu la ceinture`, `${defendingChampion} perdió el cinturón`)}
          </span>
        ) : null}
        {fight.title_type === 'interim' && !/interim/i.test(fight.label) ? (
          <span className="text-xs text-[var(--muted)]">{L(lang, 'Interino', 'Interim', 'Intérimaire', 'Interino')}</span>
        ) : null}
      </div>
      {aspinallGane ? (
        <p className="text-sm text-[var(--muted)]">
          {L(lang,
            'Aspinall foi promovido a campeão linear após a aposentadoria de Jon Jones. A luta foi interrompida após uma dedada de Gane no olho, e Aspinall manteve o cinturão.',
            'Aspinall was promoted to undisputed champion after Jon Jones retired. The fight was stopped after an eye poke by Gane, and Aspinall retained the title.',
            'Aspinall est devenu champion incontesté après la retraite de Jon Jones. Le combat a été arrêté après un doigt dans l’œil de Gane, et Aspinall a conservé le titre.',
            'Aspinall fue ascendido a campeón indiscutido tras el retiro de Jon Jones. La pelea se detuvo tras un piquete de ojo de Gane y Aspinall retuvo el cinturón.')}
        </p>
      ) : null}
      {vacancyContext ? <p className="text-sm text-[var(--muted)]">{vacancyContext}</p> : null}
      {illegalKnee ? <p className="text-sm text-[var(--muted)]">{illegalKnee}</p> : null}
      {unified ? (
        <p className="text-sm text-[var(--muted)]">
          {L(lang,
            `${fighter} entrou como campeão linear e venceu ${fight.opponent}, que era o campeão interino.`,
            `${fighter} entered as undisputed champion and beat interim champion ${fight.opponent}.`,
            `${fighter}, champion incontesté, a battu ${fight.opponent}, champion intérimaire.`,
            `${fighter}, campeón indiscutido, venció a ${fight.opponent}, campeón interino.`)}
        </p>
      ) : null}
      {vacant ? (
        <p className="text-sm text-[var(--muted)]">
          {reignEndContext(vacant, lang)}
        </p>
      ) : null}
      <p className="text-xs text-[var(--muted)]">
        {date && fight.date ? <time dateTime={fight.date}>{date}</time> : null}
        {date && details.length ? ' · ' : null}
        {details.join(' · ')}
      </p>
      {fight.event ? <p className="text-xs text-[var(--muted)]">{fight.event}</p> : null}
      {fighter ? (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">{L(lang, 'História da disputa', 'Fight story', 'Histoire du combat', 'Historia de la pelea')}</summary>
          <div className="mt-2 space-y-2 border-l border-[var(--rule)] pl-3">
            <p>{divisionOutcome ?? (action ? namedRole : `${fighter} · ${roleLabel}`)}.</p>
            {championAtStart ? (
              <p>{L(lang, 'Defensor do cinturão', 'Defending champion', 'Champion en titre', 'Campeón defensor')}{' '}
                <strong>{championAtStart}</strong> · {L(lang, 'Desafiante', 'Challenger', 'Challenger', 'Retador')}{' '}<strong>{normalizeFighterName(championAtStart) === normalizeFighterName(fighter) ? fight.opponent : fighter}</strong>
              </p>
            ) : null}
            {reign ? (
              <p>
                {L(lang, 'A luta iniciou este reinado', 'This fight began the reign', 'Ce combat a ouvert ce règne', 'Esta pelea inició el reinado')}{' · '}
                {[
                  reign.days_held == null ? null : `${reign.days_held} ${L(lang, 'dias', 'days', 'jours', 'días')}`,
                  `${reign.defenses_count} ${t('champions.defenses')}`,
                  reign.is_current ? L(lang, 'Reinado atual', 'Current reign', 'Règne actuel', 'Reinado actual') : endReasonLabel(reign.end_reason, lang),
                ].filter(Boolean).join(' · ')}
              </p>
            ) : null}
            {vacancyEvent ? (
              <p>
                <a className="font-semibold underline underline-offset-4" href={vacancyEvent}>
                  {L(lang, 'Evento relacionado no UFC', 'Related event on UFC.com', 'Événement associé sur UFC.com', 'Evento relacionado en UFC.com')}
                </a>
              </p>
            ) : null}
            {source ? <a className="inline-block font-semibold underline underline-offset-4" href={source}>{L(lang, 'Ver fonte do resultado', 'View result source', 'Consulter la source du résultat', 'Ver fuente del resultado')}</a> : null}
          </div>
        </details>
      ) : null}
    </li>
  )
}
