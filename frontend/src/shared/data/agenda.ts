export const brasiliaTimeZone = 'America/Sao_Paulo'
export const agendaNationalityId = 'nationality'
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

export function agendaDayInZone(date: Date, timeZone?: string) {
  return date.toLocaleDateString('sv-SE', { timeZone })
}
