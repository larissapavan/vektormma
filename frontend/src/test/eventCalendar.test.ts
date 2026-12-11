import { describe, expect, it } from 'vitest'
import { eventCalendar } from '../shared/data/eventCalendar'

describe('event calendar', () => {
  const event = { id: 'test', org: 'ufc', name: 'Fight, Night', date: '2026-12-12', location: 'City; Arena', path: '/events/test' }
  const now = new Date('2026-12-11T10:00:00Z')

  it('converts a confirmed start to UTC and escapes calendar fields', () => {
    const result = eventCalendar({ ...event, starts_at: '2026-12-12T19:00:00-08:00' }, 'https://www.vektormma.com', now)
    expect(result).toContain('DTSTART:20261213T030000Z\r\n')
    expect(result).toContain('SUMMARY:Fight\\, Night\r\n')
    expect(result).toContain('LOCATION:City\\; Arena\r\n')
  })

  it('preserves a known calendar date and skips undated cards', () => {
    expect(eventCalendar(event, 'https://www.vektormma.com', now)).toContain('DTSTART;VALUE=DATE:20261212\r\n')
    expect(eventCalendar({ ...event, date: null }, 'https://www.vektormma.com', now)).toBeNull()
  })
})
