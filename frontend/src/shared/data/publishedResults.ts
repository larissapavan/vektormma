import recentResults from '../../seo/recentResults.json'
import { normalizeFighterName } from '../hooks/useFighterImages'
import type { EventPage, FightRecord, FighterPerformance, FighterProfile, RecentResults, RecordSummary, ResultEvent, UpcomingBout } from '../types/api'

const published = recentResults as EventPage[]

const latestBmf = [...published].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  .flatMap((card) => card.fights.filter((fight) => fight.bmf_title && fight.winner)
    .map((fight) => ({ date: card.date, winner: normalizeFighterName(fight.winner!) })))[0]

export function withPublishedBmf(profile: FighterProfile): FighterProfile {
  if (!latestBmf?.date || (profile.ufc_last_fight ?? '') > latestBmf.date) return profile
  const currentTitles = profile.current_titles ?? []
  const badges = profile.badges ?? []
  const isBmf = (title: string) => title.toUpperCase() === 'BMF'
  const current = normalizeFighterName(profile.name) === latestBmf.winner
  const held = badges.includes('bmf_current') || badges.includes('bmf') || currentTitles.some(isBmf)
  if (!current && !held) return profile
  const otherBadges = badges.filter((badge) => badge !== 'bmf' && badge !== 'bmf_current')
  const otherCurrentTitles = currentTitles.filter((title) => !isBmf(title))
  return {
    ...profile,
    badges: [current ? 'bmf_current' : 'bmf', ...otherBadges],
    current_titles: current ? [...otherCurrentTitles, 'BMF'] : otherCurrentTitles,
  }
}

export function publishedEvent(slug: string): EventPage | undefined {
  return published.find((event) => event.slug === slug)
}

export function isPublishedComplete(event: { slug?: string | null; name: string; date: string | null }): boolean {
  return published.some((card) => card.status === 'past' && (
    card.slug === event.slug || (card.date === event.date && card.name === event.name)
  ))
}

export function recentPublishedResults(days: number, live?: RecentResults, now = new Date()): RecentResults | undefined {
  const start = new Date(now)
  start.setUTCDate(start.getUTCDate() - (days - 1))
  const since = live?.since ?? start.toISOString().slice(0, 10)
  const until = live?.until ?? now.toISOString().slice(0, 10)
  const events = [...(live?.events ?? [])]
  let added = false

  for (const card of published) {
    if (!card.date || card.date < since || card.date > until) continue
    const index = events.findIndex((event) => event.org_id === 'ufc' && (
      event.slug === card.slug || (event.name === card.name && event.date === card.date)
    ))
    if (index >= 0 && events[index].decided >= card.decided) continue
    const { slug, org_id, org_name, name, date, location, fights, decided, total } = card
    const result: ResultEvent = { slug, org_id, org_name, name, date, location, fights, decided, total }
    if (index >= 0) events[index] = result
    else events.push(result)
    added = true
  }

  if (!added) return live
  events.sort((a, b) => b.date.localeCompare(a.date) || Number(b.org_id === 'ufc') - Number(a.org_id === 'ufc') || b.decided - a.decided)
  const scored = events.flatMap((event) => event.fights).filter((fight) => fight.pick?.correct != null)
  return { since, until, events, picks_resolved: scored.length, picks_correct: scored.filter((fight) => fight.pick?.correct).length }
}

export function removePublishedUpcoming<T extends { next_fight?: UpcomingBout | null; upcoming_fights?: UpcomingBout[] }>(
  entry: T,
): T {
  const isComplete = (bout: UpcomingBout) => isPublishedComplete({ name: bout.event_name, date: bout.event_date })
  const upcoming = entry.upcoming_fights?.filter((bout) => !isComplete(bout))
  const next = entry.next_fight && isComplete(entry.next_fight) ? upcoming?.[0] ?? null : entry.next_fight
  return { ...entry, next_fight: next, upcoming_fights: upcoming }
}

function matchingFight(a: FightRecord, b: FightRecord): boolean {
  return a.date === b.date && normalizeFighterName(a.opponent) === normalizeFighterName(b.opponent)
}

function updatedRecord(record: RecordSummary | null | undefined, fights: FightRecord[]) {
  if (!record || !fights.length) return record
  const wins = record.wins + fights.filter((fight) => fight.result === 'win').length
  const losses = record.losses + fights.filter((fight) => fight.result === 'loss').length
  const draws = (record.draws ?? 0) + fights.filter((fight) => fight.outcome === 'D').length
  const nc = (record.nc ?? 0) + fights.filter((fight) => fight.outcome === 'NC').length
  const total = record.total + fights.length
  return { total, wins, losses, draws, nc, win_rate: Math.round(100 * wins / total) }
}

export function withPublishedFighterResults(performance: FighterPerformance): FighterPerformance {
  const profile = removePublishedUpcoming(performance)
  const key = normalizeFighterName(profile.fighter)
  const official: FightRecord[] = []
  for (const card of published) {
    for (const fight of card.fights) {
      if (fight.outcome === 'pending') continue
      const [first, second] = [fight.fighter_1, fight.fighter_2].map(normalizeFighterName)
      if (key !== first && key !== second) continue
      official.push({
        event_name: card.name, date: card.date, location: card.location,
        opponent: key === first ? fight.fighter_2 : fight.fighter_1,
        result: fight.winner ? (normalizeFighterName(fight.winner) === key ? 'win' : 'loss') : null,
        outcome: fight.outcome === 'draw' ? 'D' : fight.outcome === 'no_contest' ? 'NC' : null,
        weight_class: fight.weight_class, method: fight.method, method_detail: fight.method_detail,
        round: fight.round, time: fight.time, winner: fight.winner,
        title_fight: fight.title_fight ?? false, bmf_title: fight.bmf_title,
        organization: 'UFC', is_ufc: true,
      })
    }
  }
  if (!official.length) return profile

  const recorded = [...profile.career_timeline, ...profile.last_performances]
  const added = official.filter((fight) => !recorded.some((entry) => matchingFight(entry, fight)))
  const timeline = [...profile.career_timeline, ...official.filter((fight) => !profile.career_timeline.some((entry) => matchingFight(entry, fight)))]
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
  const lastDate = profile.last_performances.at(-1)?.date
  const recent = [...profile.last_performances, ...official.filter((fight) =>
    (!lastDate || (fight.date ?? '') >= lastDate) && !profile.last_performances.some((entry) => matchingFight(entry, fight)),
  )].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 5)
  const markTitle = (fight: FightRecord) => official.some((entry) => entry.bmf_title && matchingFight(entry, fight))
    ? { ...fight, bmf_title: true }
    : fight
  return {
    ...profile,
    total_fights: profile.total_fights + added.length,
    wins: profile.wins + added.filter((fight) => fight.result === 'win').length,
    losses: profile.losses + added.filter((fight) => fight.result === 'loss').length,
    ufc_record: updatedRecord(profile.ufc_record, added),
    complete_record: updatedRecord(profile.complete_record, added),
    career_timeline: timeline.map(markTitle),
    last_performances: recent.map(markTitle),
  }
}
