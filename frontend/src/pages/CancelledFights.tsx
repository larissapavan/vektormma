import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Ban } from 'lucide-react'

import { L, localeTag, pick } from '../i18n/lang'
import { FighterAvatar } from '../shared/components/FighterAvatar'
import { FlagList, TitleFightBadge } from '../shared/components/FighterBadges'
import { LoadingSkeleton } from '../shared/components/LoadingSkeleton'
import { SectionHeading } from '../shared/components/SectionHeading'
import { WinProbabilityBar } from '../shared/components/WinProbabilityBar'
import { REASON_LABELS, storyFor } from '../shared/data/cancelledFights'
import { getDivisionName } from '../shared/data/divisions'
import { useCancelledFights } from '../shared/hooks/useCancelledFights'
import type { CancelledFight, CancelledFighter } from '../shared/types/api'

export function CancelledFights() {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const { fights, loading, error } = useCancelledFights()
  return (
    <div className="space-y-5 sm:space-y-6">
      <header>
        <SectionHeading
          level={1}
          title={L(lang, 'As lutas que nunca aconteceram', 'The fights that never happened', 'Les combats qui n’ont jamais eu lieu', 'Las peleas que nunca ocurrieron')}
          description={L(
            lang,
            'Veja por que esses confrontos do UFC foram cancelados e como o modelo analisa os lutadores hoje.',
            'See why these UFC matchups fell through and how the model assesses the fighters today.',
            'Découvrez pourquoi ces combats de l’UFC ont été annulés et comment le modèle évalue les combattants aujourd’hui.',
            'Descubre por qué se cancelaron estos enfrentamientos de la UFC y cómo evalúa el modelo a los peleadores hoy.',
          )}
        />
      </header>

      {error ? <p role="alert" className="error-note">{error}</p> : null}

      {loading ? (
        <div className="grid gap-4">
          {Array.from({ length: 3 }).map((_, index) => (
            <LoadingSkeleton key={index} className="h-72" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:gap-5">
          {fights.map((fight) => (
            <FightCard key={fight.id} fight={fight} />
          ))}
        </div>
      )}
    </div>
  )
}

function FightCard({ fight }: { fight: CancelledFight }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const date = new Date(`${fight.event_date}T00:00:00Z`).toLocaleDateString(localeTag(lang), { dateStyle: 'long', timeZone: 'UTC' })
  const headingId = `cancelled-${fight.id}`
  const names = `${fight.fighter_1.name} vs. ${fight.fighter_2.name}`
  const canAnalyze = Boolean(fight.fighter_1.profile_name && fight.fighter_2.profile_name)

  return (
    <article aria-labelledby={headingId} className="surface-card overflow-hidden rounded-sm border border-[var(--border-subtle)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-2.5 sm:px-6">
        <Ban className="h-4 w-4 shrink-0 text-[var(--ink)]" aria-hidden="true" />
        <p className="text-xs font-bold text-[var(--text-main)]">
          {fight.event_name} <span className="font-medium text-[var(--text-muted)]">· {date}</span>
        </p>
        <span className="text-xs font-semibold text-[var(--text-secondary)]">{getDivisionName(fight.weight_class, lang)}</span>
        <TitleFightBadge fight={{ title_fight: fight.title_fight, weight_class: fight.weight_class }} />
        <span className="ml-auto border border-[var(--ink)] px-2 py-0.5 text-label font-bold text-[var(--ink)]">
          {pick(lang, REASON_LABELS[fight.reason])}
        </span>
      </div>

      <div className="space-y-4 px-4 py-4 sm:px-6 sm:py-5">
        <div>
          <h2 id={headingId} className="font-display text-xl font-extrabold text-[var(--text-main)] sm:text-2xl">
            {names}
          </h2>
          {fight.attempts > 1 ? (
            <p className="mt-1 text-xs font-bold text-[var(--ink)]">
              {L(lang, `Marcada ${fight.attempts} vezes`, `Booked ${fight.attempts} times`, `Programmé ${fight.attempts} fois`, `Programada ${fight.attempts} veces`)}
            </p>
          ) : null}
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--text-secondary)]">{storyFor(lang, fight.id, fight.reason, fight.withdrew)}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <FighterSummary fighter={fight.fighter_1} />
          <FighterSummary fighter={fight.fighter_2} />
        </div>
        <ModelView fight={fight} />

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
          {canAnalyze ? (
            <Link
              to={`/predictor?a=${encodeURIComponent(fight.fighter_1.name)}&b=${encodeURIComponent(fight.fighter_2.name)}`}
              className="inline-flex min-h-10 items-center gap-1 font-bold text-[var(--ink)]"
            >
              {L(lang, 'Analisar o confronto', 'Analyze the matchup', 'Analyser le duel', 'Analizar el cruce')}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
          <a
            href={`https://www.reddit.com/r/MMA/search/?q=${encodeURIComponent(`${fight.fighter_1.name} ${fight.fighter_2.name}`)}&restrict_sr=1&sort=top`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-10 items-center gap-1 font-semibold text-[var(--text-secondary)] underline-offset-2 hover:underline"
          >
            {L(lang, 'Debater no r/MMA', 'Discuss on r/MMA', 'En discuter sur r/MMA', 'Debatir en r/MMA')}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          {fight.source_url ? (
            <a
              href={fight.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1 font-semibold text-[var(--text-secondary)] underline-offset-2 hover:underline"
            >
              {L(lang, 'Fonte', 'Source', 'Source', 'Fuente')}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </div>
    </article>
  )
}

function FighterSummary({ fighter }: { fighter: CancelledFighter }) {
  const { i18n } = useTranslation()
  const lang = i18n.language
  return (
    <div className="flex min-h-20 items-center gap-3 border border-[var(--rule)] p-3">
      <FighterAvatar name={fighter.name} imageUrl={fighter.image_url} className="h-16 w-16" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-bold text-[var(--text-main)]">{fighter.name}</span>
        <span className="mt-1 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <FlagList fighter={{ country_code: fighter.country_code }} />
          {fighter.record ? (
            <span title={L(lang, 'Cartel atual, não o da época da luta marcada', 'Record today, not at the time the fight was booked', 'Bilan actuel, pas celui de l’époque où le combat était prévu', 'Récord actual, no el de cuando se programó la pelea')}>
              {fighter.record}
            </span>
          ) : null}
        </span>
      </span>
    </div>
  )
}

function ModelView({ fight }: { fight: CancelledFight }) {
  const { i18n } = useTranslation()
  const lang = i18n.language

  if (!fight.model) {
    const retired = [fight.fighter_1, fight.fighter_2].filter((fighter) => fighter.ufc_status !== 'active').map((fighter) => fighter.name)
    const many = retired.length > 1
    return (
      <p className="rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs leading-5 text-[var(--text-secondary)]">
        {retired.length
          ? L(
              lang,
              `O modelo fica de fora desta: ele lê só os números atuais de cada lutador, e ${retired.join(' e ')} ${many ? 'já não competem' : 'já não compete'} no UFC.`,
              `The model sits this one out: it reads only each fighter’s current numbers, and ${retired.join(' and ')} no longer ${many ? 'compete' : 'competes'} in the UFC.`,
              `Le modèle s’abstient ici : il ne lit que les chiffres actuels de chaque combattant, et ${retired.join(' et ')} ne ${many ? 'combattent' : 'combat'} plus à l’UFC.`,
              `El modelo se abstiene aquí: solo lee las cifras actuales de cada peleador, y ${retired.join(' y ')} ya no ${many ? 'compiten' : 'compite'} en la UFC.`,
            )
          : L(lang, 'O modelo não tem um palpite para esta luta.', 'The model has no pick for this fight.', 'Le modèle n’a pas de pronostic pour ce combat.', 'El modelo no tiene pronóstico para esta pelea.')}
      </p>
    )
  }

  const model = fight.model
  return (
    <div className="space-y-3 rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-3">
      <p className="text-xs font-bold text-[var(--text-muted)]">
        {L(lang, 'O modelo, se lutassem hoje', 'The model, if they fought today', 'Le modèle, s’ils combattaient aujourd’hui', 'El modelo, si pelearan hoy')}
      </p>
      <WinProbabilityBar
        nameA={fight.fighter_1.name}
        nameB={fight.fighter_2.name}
        probabilityA={model.fighter_1_probability}
        probabilityB={1 - model.fighter_1_probability}
        predictedWinner={model.predicted_winner}
        compact
      />
    </div>
  )
}
