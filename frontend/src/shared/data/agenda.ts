export const brasiliaTimeZone = 'America/Sao_Paulo'

export function agendaDayInZone(date: Date, timeZone?: string) {
  return date.toLocaleDateString('sv-SE', { timeZone })
}
