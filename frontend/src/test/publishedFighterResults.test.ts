import { describe, expect, it, vi } from 'vitest'
import { removePublishedUpcoming, withPublishedBmf, withPublishedFighterResults } from '../shared/data/publishedResults'
import type { FighterPerformance, FighterProfile, UpcomingBout } from '../shared/types/api'

vi.mock('../seo/recentResults.json', async () => ({ default: [(await import('./fixtures')).publishedCard] }))

const booked: UpcomingBout = {
  event_name: 'UFC 335: Oliveira vs. Lopes', event_date: '2026-12-12', opponent: 'Diego Lopes',
}
const future: UpcomingBout = { event_name: 'Another card', event_date: '2027-02-01', opponent: 'Another fighter' }
const stale: FighterPerformance = {
  fighter: 'Charles Oliveira', total_fights: 37, wins: 25, losses: 11,
  ufc_record: { total: 37, wins: 25, losses: 11, nc: 1 },
  complete_record: { total: 49, wins: 37, losses: 11, nc: 1 },
  method_breakdown: {}, round_distribution: {}, avg_win_time_seconds: null, weight_class_history: [],
  last_performances: [], career_timeline: [], yearly_trends: [],
  next_fight: booked, upcoming_fights: [booked, future],
}

describe('profiles with a published result and a stale API', () => {
  it('moves the fight from next bout to the 2026 history and updates both records', () => {
    const updated = withPublishedFighterResults(stale)
    expect(updated.next_fight).toBe(future)
    expect(updated.upcoming_fights).toEqual([future])
    expect(updated.career_timeline.at(-1)).toMatchObject({
      date: '2026-12-12', opponent: 'Diego Lopes', result: 'loss', method: 'KO/TKO', round: 1,
      time: '0:58', bmf_title: true,
    })
    expect(updated.last_performances[0]).toEqual(updated.career_timeline.at(-1))
    expect(updated.ufc_record).toMatchObject({ total: 38, wins: 25, losses: 12, nc: 1 })
    expect(updated.complete_record).toMatchObject({ total: 50, wins: 37, losses: 12 })
    expect(withPublishedFighterResults(updated)).toEqual(updated)
  })

  it('leaves no upcoming fight when the last listed fight was on the completed card', () => {
    expect(removePublishedUpcoming({ next_fight: booked })).toMatchObject({ next_fight: null })
  })

  it('does not add to either record when the result is already in the live history', () => {
    const updated = withPublishedFighterResults(stale)
    const live = { ...updated, last_performances: [] }
    expect(withPublishedFighterResults(live).ufc_record).toBe(live.ufc_record)
    expect(withPublishedFighterResults(live).complete_record).toBe(live.complete_record)
  })
})

it('moves the BMF badge from Charles Oliveira to Diego Lopes when the API still shows the previous champion', () => {
  const charles = {
    name: 'Charles Oliveira', ufc_last_fight: '2026-03-07', badges: ['bmf_current'],
    current_titles: ['BMF'], former_titles: ['Lightweight'],
  } as FighterProfile
  const diego = { name: 'Diego Lopes', ufc_last_fight: '2026-06-14', badges: ['dwcs'] } as FighterProfile
  expect(withPublishedBmf(charles)).toMatchObject({
    badges: ['bmf'], current_titles: [], former_titles: ['Lightweight'],
  })
  expect(withPublishedBmf(diego)).toMatchObject({ badges: ['bmf_current', 'dwcs'], current_titles: ['BMF'] })
  const later = { ...charles, ufc_last_fight: '2027-01-01' }
  expect(withPublishedBmf(later)).toBe(later)
})

it('repairs a stale total when the official result already appears in a complete timeline', () => {
  const repaired = withPublishedFighterResults(stale)
  const finalFight = repaired.career_timeline.at(-1)!
  const history = [
    ...Array.from({ length: 25 }, (_, n) => ({ ...finalFight, date: '2025-01-01', opponent: `Win ${n}`, result: 'win' as const })),
    ...Array.from({ length: 11 }, (_, n) => ({ ...finalFight, date: '2025-01-01', opponent: `Loss ${n}` })),
    { ...finalFight, date: '2025-01-01', opponent: 'No contest', result: null, outcome: 'NC' },
    finalFight,
  ]
  const next = withPublishedFighterResults({ ...stale, career_timeline: history, last_performances: [finalFight] })
  expect(next.ufc_record).toMatchObject({ total: 38, wins: 25, losses: 12, nc: 1 })
  expect(next.career_timeline).toHaveLength(38)
})
