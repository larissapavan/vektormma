import { it, expect } from 'vitest'
import { watchedChanges } from '../shared/data/watch'
import { googleCalendarLink } from '../shared/data/reminder'

it('matches either side of a substitution once and ignores unconfirmed removals', () => {
  const change = ['2026-02-01', 'ufc', '2026-03-01', 'Card', 'replacement', 'A × C', 'A × B']
  const log = [change, [...change.slice(0, 4), 'removed', 'A × B']]
  for (const name of ['A', 'B', 'C']) {
    expect(watchedChanges(log, { ['ufc|' + name]: '2026-01-01' }, '2026-01-01')).toEqual([change])
  }
  expect(watchedChanges(log, { ufc: '2026-02-02' }, '2026-01-01')).toEqual([])
  expect(watchedChanges(log, { ufc: '2026-01-01' }, '2026-02-02')).toEqual([])
})

it('keeps the local start across midnight and safely quotes the title', () => {
  const params = new URL(googleCalendarLink('card', 'A & B', '2026-12-31T20:30:00-03:00')).searchParams
  expect(params.get('dates')).toBe('20261231T233000Z/20270101T003000Z')
  expect(params.get('text')).toBe('A & B')
  expect(params.get('details')).toBe('https://www.vektormma.com/events/card')
})
