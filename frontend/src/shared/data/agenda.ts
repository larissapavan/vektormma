export const brasiliaTimeZone = 'America/Sao_Paulo'
export const agendaNationalityId = 'nationality'
const datePreferenceKey = 'vektor:agenda-dates'
const nationalityPreferenceKey = 'vektor:agenda-nationality'

export function readAgendaNationality() {
  try {
    const code = localStorage.getItem(nationalityPreferenceKey) ?? ''
    return /^[A-Z]{2}$/.test(code) ? code : ''
  } catch {
    return ''
  }
}

export function saveAgendaNationality(code: string) {
  try {
    if (code) localStorage.setItem(nationalityPreferenceKey, code)
    else localStorage.removeItem(nationalityPreferenceKey)
  } catch {
    // The filter still works through the URL when storage is unavailable.
  }
}

export function agendaShortcutPath() {
  try {
    const dates = localStorage.getItem(datePreferenceKey)
    return dates ? `/mma?${dates}` : '/mma'
  } catch {
    return '/mma'
  }
}

export function saveAgendaDates(params: URLSearchParams) {
  const dates = new URLSearchParams()
  for (const key of ['start', 'end']) {
    const value = params.get(key)
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) dates.set(key, value)
  }
  const start = dates.get('start')
  const end = dates.get('end')
  if (start && end && start > end) return
  try {
    if (dates.size) localStorage.setItem(datePreferenceKey, dates.toString())
    else localStorage.removeItem(datePreferenceKey)
  } catch {
    // The current date filter is still available through the URL.
  }
}

export function agendaDayInZone(date: Date, timeZone?: string) {
  return date.toLocaleDateString('sv-SE', { timeZone })
}
