import { eventPath } from '../../seo/events'
import { orgPath } from '../../shared/data/orgs'
import type { Entry } from '../../shared/data/watch'
import { normalizeFighterName } from '../../shared/hooks/useFighterImages'
import type { EventSummary, ResultEvent } from '../../shared/types/api'

export function featuredResult(results: ResultEvent[], today: string, nextEvent: EventSummary | null) {
  const oldest = new Date(`${today}T00:00:00Z`)
  oldest.setUTCDate(oldest.getUTCDate() - 2)
  const since = oldest.toISOString().slice(0, 10)
  return results.find((event) => event.decided > 0 && event.date >= since && event.date <= today &&
    (nextEvent?.date !== today || (event.org_id === 'ufc' && event.date === today &&
      (event.name === nextEvent.name || Boolean(event.slug && event.slug === nextEvent.slug)))))
}

function cardPath(org: string, name: string) {
  return `${orgPath(org, 'events')}?q=${encodeURIComponent(name)}`
}

export function resultCardPath(event: ResultEvent) {
  if (event.org_id !== 'ufc') return cardPath(event.org_id, event.name)
  return event.slug ? eventPath(event.slug) : '/results'
}

type NewsItem = {
  id: string
  kind: 'announced' | 'replacement' | 'result'
  org: string
  date: string
  event: string
  path: string
  fighters: string[]
  replacement?: [string, string]
}

export type NewsSnapshot = Partial<Record<'results' | 'feed', string[]>>
export const newsSnapshotKey = 'vektor:home-news:v1'

function fighterKey(org: string, name: string) {
  return `${org}|${normalizeFighterName(name)}`
}

function boutKey(org: string, date: string, names: string[]) {
  return JSON.stringify([org, date, names.map(normalizeFighterName).sort()])
}

export function resultNews(results: ResultEvent[]): NewsItem[] {
  return results.flatMap((event) => event.fights.flatMap((fight) => {
    if (fight.outcome === 'pending') return []
    const fighters = [fight.fighter_1, fight.fighter_2]
    return [{
      id: JSON.stringify([boutKey(event.org_id, event.date, fighters), fight.discipline ?? '']),
      kind: 'result', org: event.org_id, date: event.date, event: event.name, path: resultCardPath(event), fighters,
    }]
  }))
}

export function bookingNews(feed: Entry[], today: string): NewsItem[] {
  const oldest = new Date(`${today}T00:00:00Z`)
  oldest.setUTCDate(oldest.getUTCDate() - 14)
  const since = oldest.toISOString().slice(0, 10)
  return feed.flatMap(([date, org, kind, pair, event]): NewsItem[] => {
    if (kind === 'bout' && date >= today) {
      const fighters = pair.split(' × ')
      return [{ id: boutKey(org, date, fighters), kind: 'announced', org, date, event, path: cardPath(org, event), fighters }]
    }
    if (kind !== 'replacement' || date < since || date > today) return []
    const [outgoing, incoming] = pair.split(' → ')
    if (!outgoing || !incoming) return []
    return [{
      id: JSON.stringify([org, date, pair, event]), kind, org, date, event, path: '/movements',
      fighters: [outgoing, incoming, event.split(' · ')[0]], replacement: [outgoing, incoming],
    }]
  })
}

export function favoriteNews(results: NewsItem[], feed: NewsItem[], favorites: string[], previous: NewsSnapshot): NewsItem[] {
  const following = new Set(favorites.flatMap((id) => {
    const [org, name] = id.split('|')
    return name ? [fighterKey(org, name)] : []
  }))
  const seenResults = new Set(previous.results)
  const seenFeed = new Set(previous.feed)
  const resolved = new Set(results.map((item) => boutKey(item.org, item.date, item.fighters)))
  const candidates = [
    ...(previous.results ? results.filter((item) => !seenResults.has(item.id)) : []),
    ...(previous.feed ? feed.filter((item) => !seenFeed.has(item.id) &&
      (item.kind === 'replacement' || !resolved.has(item.id))) : []),
  ]
  const grouped = new Map<string, NewsItem>()
  for (const item of candidates) {
    const fighters = item.fighters.filter((name) => following.has(fighterKey(item.org, name)))
    if (!fighters.length) continue
    const id = item.kind === 'replacement' ? item.id : JSON.stringify([item.kind, item.org, item.date, item.event])
    const existing = grouped.get(id)
    grouped.set(id, { ...item, id, fighters: [...new Set([...(existing?.fighters ?? []), ...fighters])] })
  }

  const priority = { result: 0, replacement: 1, announced: 2 }
  return [...grouped.values()].sort((a, b) => priority[a.kind] - priority[b.kind] ||
    (a.kind === 'announced' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))).slice(0, 3)
}

export function readNewsSnapshot(): NewsSnapshot {
  try {
    const data = JSON.parse(localStorage.getItem(newsSnapshotKey) ?? '{}')
    const ids = (value: unknown) => Array.isArray(value)
      ? value.filter((id): id is string => typeof id === 'string')
      : undefined
    return { results: ids(data?.results), feed: ids(data?.feed) }
  } catch {
    return {}
  }
}

export function saveNewsSnapshot(results: NewsItem[] | null, feed: NewsItem[] | null) {
  if (results === null && feed === null) return
  try {
    const previous = readNewsSnapshot()
    const merge = (known: string[] | undefined, current: NewsItem[] | null) =>
      current === null ? known : [...new Set([...(known ?? []), ...current.map((item) => item.id)])].slice(-3000)
    localStorage.setItem(newsSnapshotKey, JSON.stringify({
      results: merge(previous.results, results), feed: merge(previous.feed, feed),
    }))
  } catch {
    // A storage restriction should not interrupt the home page.
  }
}
