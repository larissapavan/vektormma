import { reviewedOn, reviewedRecord } from '../data/reviewedRecords'
import { L } from '../../i18n/lang'
import { normalizeFighterName } from '../hooks/useFighterImages'
import type { FighterPerformance, FighterProfile, RecordSummary } from '../types/api'

export function fighterRecords(profile?: FighterProfile | null, performance?: FighterPerformance | null) {
  const current = !profile || !performance || normalizeFighterName(profile.name) === normalizeFighterName(performance.fighter)
    ? performance : null
  const ufc = current?.ufc_record ?? profile?.ufc_record
  const reviewed = reviewedRecord(profile?.name ?? current?.fighter)
  const latest = current?.complete_record ?? profile?.complete_record
  if (reviewed && (profile?.ufc_last_fight ?? '') <= reviewedOn && (!latest || latest.total <= reviewed.total)) {
    return { professional: reviewed, ufc }
  }
  const professional = current?.complete_record ?? profile?.complete_record ??
    (profile?.wins != null && profile.losses != null
      ? {
          wins: profile.wins,
          losses: profile.losses,
          draws: profile.draws ?? 0,
          total: profile.wins + profile.losses + (profile.draws ?? 0),
        }
      : null)
  return { professional, ufc }
}

export function formatFighterRecord(record: RecordSummary, lang: string) {
  const wins = L(lang, 'V', 'W', 'V', 'V')
  const losses = L(lang, 'D', 'L', 'D', 'D')
  const draws = L(lang, 'E', 'D', 'N', 'E')
  return [
    `${record.wins}${wins}`,
    `${record.losses}${losses}`,
    record.draws ? `${record.draws}${draws}` : '',
    record.nc ? `${record.nc}\u00a0NC` : '',
  ].filter(Boolean).join(' · ')
}

export function FighterRecords({ profile, performance, lang }: {
  profile?: FighterProfile | null
  performance?: FighterPerformance | null
  lang: string
}) {
  const { professional, ufc } = fighterRecords(profile, performance)
  if (!professional && !ufc) return null
  const cards = [
    { label: L(lang, 'Cartel profissional', 'Professional record', 'Palmarès professionnel', 'Récord profesional'), record: professional },
    { label: L(lang, 'Cartel no UFC', 'UFC record', 'Palmarès UFC', 'Récord en UFC'), record: ufc },
  ]
  return (
    <dl className={`grid gap-2 ${professional && ufc ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {cards.map(({ label, record }) => record ? (
        <div key={label} className="min-w-0 rounded-md border border-[var(--rule)] bg-[var(--mat)] px-3 py-2">
          <dt className="text-xs font-semibold text-[var(--muted)]">{label}</dt>
          <dd className="mt-0.5 font-display text-xl font-bold leading-tight tabular-nums sm:text-2xl">
            {formatFighterRecord(record, lang)}
          </dd>
        </div>
      ) : null)}
    </dl>
  )
}
