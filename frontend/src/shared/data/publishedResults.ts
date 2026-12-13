import recentResults from '../../seo/recentResults.json'
import type { EventPage, RecentResults, ResultEvent } from '../types/api'

const published = recentResults as EventPage[]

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
