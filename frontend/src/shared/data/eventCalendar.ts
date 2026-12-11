type CalendarEvent = { id: string; org: string; name: string; date: string | null; starts_at?: string | null; location: string; path: string }

function text(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\n|\r/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function utc(value: Date) {
  return value.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
}

function fold(value: string) {
  const encoder = new TextEncoder()
  let line = ''
  let length = 0
  const lines = []
  for (const char of value) {
    const bytes = encoder.encode(char).length
    if (length + bytes > 75) {
      lines.push(line)
      line = ' '
      length = 1
    }
    line += char
    length += bytes
  }
  return [...lines, line].join('\r\n')
}

export function eventCalendar(event: CalendarEvent, origin: string, now = new Date()) {
  const start = event.starts_at ? new Date(event.starts_at) : null
  const day = event.date && /^\d{4}-\d{2}-\d{2}$/.test(event.date) ? event.date.replace(/-/g, '') : null
  const timing = start && Number.isFinite(start.getTime()) ? `DTSTART:${utc(start)}` : day ? `DTSTART;VALUE=DATE:${day}` : null
  if (!timing) return null
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vektor MMA//Calendar//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${text(`${event.org}-${event.id}`)}@vektormma.com`, `DTSTAMP:${utc(now)}`,
    timing, `SUMMARY:${text(event.name)}`, `LOCATION:${text(event.location)}`, `URL:${new URL(event.path, origin).href}`,
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n')
}

export function downloadEventCalendar(event: CalendarEvent) {
  const data = eventCalendar(event, window.location.origin)
  if (!data) return
  const url = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'vektor-card.ics'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
