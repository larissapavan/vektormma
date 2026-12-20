/** Calendar apps can remind the viewer even after they close the browser. */
export function calendarLink(slug: string, title: string, start: string, now = new Date()) {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const name = title.replace(/[\r\n]+/g, ' ').replace(/[\\;,]/g, '\\$&')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vektor MMA//Fight Night//EN',
    'BEGIN:VEVENT',
    'UID:' + encodeURIComponent(slug) + '@vektormma.com',
    'DTSTAMP:' + stamp(now),
    'DTSTART:' + stamp(new Date(start)),
    'SUMMARY:' + name,
    'URL:https://www.vektormma.com/events/' + encodeURIComponent(slug),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-PT30M',
    'DESCRIPTION:' + name,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.join('\r\n'))
}

/** Reserve the first hour as a reminder, not a prediction of the card's duration. */
export function googleCalendarLink(slug: string, title: string, start: string) {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const from = Date.parse(start)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: stamp(from) + '/' + stamp(from + 3600000),
    details: 'https://www.vektormma.com/events/' + encodeURIComponent(slug),
  })
  return 'https://calendar.google.com/calendar/render?' + params
}
