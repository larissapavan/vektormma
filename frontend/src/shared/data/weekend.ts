import { agendaDayInZone, brasiliaTimeZone } from './agenda'

export function shiftCalendarDay(day: string, offset: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function weekendForDay(day: string) {
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay()
  const start = shiftCalendarDay(day, -(weekday + 2) % 7)
  return { start, end: shiftCalendarDay(start, 2) }
}

export function weekendCardDay(date: string | null, startsAt?: string | null) {
  return startsAt ? agendaDayInZone(new Date(startsAt), brasiliaTimeZone) : date
}
