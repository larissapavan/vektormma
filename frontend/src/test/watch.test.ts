import { expect, it } from 'vitest'
import { follows, unread, type Entry } from '../shared/data/watch'

const bouts: Entry[] = [['2027-01-01', 'one', 'bout', 'B × A', 'Test']]
const seen = { 'one|2027-01-01|A|B': '2026-12-13' }
it('matches fighters within the followed organization', () => {
  expect(follows({ 'one|A': 'date' }, 'one', ['A'])).toBe(true)
  expect(follows({ 'one|A': 'date' }, 'pfl', ['A'])).toBe(false)
  expect(follows({ one: 'date' }, 'one')).toBe(true)
})
it('notifies only about new bookings after following and honors acknowledgement', () => {
  expect(unread(bouts, seen, { 'one|B': '2026-12-12' }, '')).toEqual(bouts)
  expect(unread(bouts, seen, { one: '2026-12-14' }, '')).toEqual([])
  expect(unread(bouts, seen, { one: '2026-12-12' }, '2026-12-14')).toEqual([])
})

it('scopes cancellation and ranking alerts to followers and respects read time', () => {
  const changes: Entry[] = [
    ['2027-01-01', 'one', 'cancelled', 'A × B', 'Test'],
    ['2026-12-14', 'one', 'ranking', 'B', 'Test'],
  ]
  const stamps = { 'one|cancelled|2027-01-01|A × B': '2026-12-13', 'one|ranking|2026-12-14|B': '2026-12-14' }
  expect(unread(changes, stamps, { 'one|B': '2026-12-11' }, '')).toEqual(changes)
  expect(unread(changes, stamps, { 'one|B': '2026-12-11' }, '2026-12-13')).toEqual(changes.slice(1))
})
