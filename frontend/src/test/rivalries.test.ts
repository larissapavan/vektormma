import { expect, it } from 'vitest'
import { buildSeries, seriesBody } from '../seo/rivalries'
import { cardAnalysis } from '../shared/data/eventText'
import type { EventFightSeo, EventSeo } from '../seo/events'

const event: EventSeo = {
  slug: 'first', date: '2022-03-02', name: 'First', location: null, status: 'past', fights: 1, main: null, picks: null,
}
const bout: EventFightSeo = {
  a: 'A Silva', b: 'B Costa', winner: 'A Silva', method: 'SUB', round: 1, time: null,
  weightClass: null, title: false, pick: null,
}

it('groups rematches in either order and excludes duplicates and undecided fights', () => {
  const events = [event, { ...event, slug: 'second', date: '2023-05-05' }]
  const slugs = new Set(['a-silva', 'b-costa'])
  const cards = { first: [bout, bout], second: [{ ...bout, a: bout.b, b: bout.a }] }
  expect(buildSeries(events, { ...cards, second: [{ ...bout, winner: null }] }, slugs)).toEqual({})
  const series = buildSeries(events, cards, slugs)['/fight/a-silva-vs-b-costa']
  expect(series.meetings.map(m => m.slug)).toEqual(['second', 'first'])
  expect(seriesBody('fr', series).sections[0].links[0].href).toBe('/fr/events/second')
})

it.each(['pt', 'en', 'fr', 'es'])('excludes missing rounds and predictions in %s', lang => {
  const fights = [bout, { ...bout, round: 2 }, { ...bout, round: null }]
  expect(cardAnalysis(lang, fights, 'past')?.paragraphs[0]).toContain('50%')
  expect(cardAnalysis(lang, fights, 'upcoming')).toBeNull()
  const picks = [0.59, 0.6].map(probability => ({ ...bout, pick: { winner: bout.a, probability } }))
  expect(cardAnalysis(lang, [...picks, bout], 'upcoming')?.paragraphs[0]).toMatch(/1\D+2\D+60/)
})
