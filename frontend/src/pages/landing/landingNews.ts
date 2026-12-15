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

type FavoriteItem = {
  kind: 'announced' | 'result'
  org: string
  date: string
  event: string
  path: string
  fighters: string[]
}

function fighterKey(org: string, name: string) {
  return `${org}|${normalizeFighterName(name)}`
}

export function favoriteNews(results: ResultEvent[], feed: Entry[], favorites: string[], today: string): FavoriteItem[] {
  const following = new Set(favorites.flatMap((id) => {
    const [org, name] = id.split('|')
    return name ? [fighterKey(org, name)] : []
  }))
  const resolved = new Set<string>()
  const history = new Map<string, FavoriteItem>()
  const announced = new Map<string, FavoriteItem>()
  const boutKey = (org: string, date: string, names: string[]) =>
    JSON.stringify([org, date, names.map(normalizeFighterName).sort()])

  function add(items: Map<string, FavoriteItem>, item: Omit<FavoriteItem, 'fighters'>, names: string[]) {
    const fighters = names.filter((name) => following.has(fighterKey(item.org, name)))
    if (!fighters.length) return
    const key = JSON.stringify([item.org, item.date, item.event])
    const previous = items.get(key)
    items.set(key, { ...item, fighters: [...new Set([...(previous?.fighters ?? []), ...fighters])] })
  }

  for (const event of results) {
    for (const fight of event.fights) {
      if (fight.outcome === 'pending') continue
      const names = [fight.fighter_1, fight.fighter_2]
      resolved.add(boutKey(event.org_id, event.date, names))
      add(history, { kind: 'result', org: event.org_id, date: event.date, event: event.name, path: resultCardPath(event) }, names)
    }
  }
  for (const [date, org, kind, pair, event] of feed) {
    if (kind !== 'bout' || date < today) continue
    const names = pair.split(' × ')
    if (resolved.has(boutKey(org, date, names))) continue
    add(announced, { kind: 'announced', org, date, event, path: cardPath(org, event) }, names)
  }

  return [
    ...[...history.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3),
    ...[...announced.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3),
  ]
}
