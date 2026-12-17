import { agendaDayInZone } from './agenda'

export const venueTime = 'venue'

export function isTimeZone(value: string | null | undefined): value is string {
  if (!value || !/^(?:UTC|[A-Za-z_]+\/[A-Za-z0-9_+/-]+)$/.test(value)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function scheduleTimeZone(preference: string, venueZone?: string | null) {
  if (isTimeZone(preference)) return preference
  return isTimeZone(venueZone) ? venueZone : 'UTC'
}

export function scheduledStart(value?: string | null) {
  if (!value || !/(?:Z|[+-]\d\d:\d\d)$/i.test(value)) return null
  const start = new Date(value)
  return Number.isNaN(start.getTime()) ? null : start
}

export function scheduleDay(date: string | null, startsAt: string | null | undefined, zone: string) {
  const start = scheduledStart(startsAt)
  return start ? agendaDayInZone(start, zone) : date
}
