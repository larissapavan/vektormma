import { it, expect } from 'vitest'
import { standings } from '../shared/data/league'
import { calendarLink } from '../shared/data/reminder'

it('counts only comparable model picks and resets a streak on a miss', () => {
  const rows = [true, true, false, true].map((correct, i) => ({
    player: 'A',
    day: '2026-12-0' + (i + 1),
    correct,
    model: i === 0 ? null : true,
  }))
  expect(standings(rows, 'all')[0]).toMatchObject({ right: 3, run: 1, best: 2, paired: 3, model: 3 })
  expect(standings(rows, 'week', new Date('2026-12-07T00:00:00Z'))).toHaveLength(0)
  expect(standings(rows, 'month', new Date('2026-12-07T00:00:00Z'))[0].count).toBe(4)
})
it('uses UTC for calendar exports and keeps line breaks out of fields', () => {
  const calendar = decodeURIComponent(calendarLink('ufc-1', 'Card\r\nEND:VEVENT', '2030-01-01T20:00:00-03:00'))
  expect(calendar).toContain('DTSTART:20300101T230000Z')
  expect(calendar).toContain('TRIGGER:-PT30M')
  expect(calendar.match(/\r\nEND:VEVENT/g)).toHaveLength(1)
})
