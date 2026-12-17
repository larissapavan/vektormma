import { useSyncExternalStore } from 'react'
const key = 'vektor:formats'
const defaults = { weight: 'lb', length: 'cm', date: 'auto', time: 'auto', eventTimeZone: 'venue' }
export type Formats = typeof defaults
function read() {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}
function subscribe(fn: () => void) {
  window.addEventListener(key, fn)
  window.addEventListener('storage', fn)
  return () => {
    window.removeEventListener(key, fn)
    window.removeEventListener('storage', fn)
  }
}
function decode(raw: string): Formats {
  try {
    return { ...defaults, ...JSON.parse(raw) }
  } catch {
    return defaults
  }
}
export function useFormats() {
  const current = decode(useSyncExternalStore(subscribe, read, () => ''))
  function save(field: keyof Formats, value: string) {
    localStorage.setItem(key, JSON.stringify({ ...current, [field]: value }))
    window.dispatchEvent(new Event(key))
  }
  return { current, save }
}
export function preferredDate(locale: string, options: Intl.DateTimeFormatOptions) {
  const choice = decode(read()).date
  if (choice === 'auto') return new Intl.DateTimeFormat(locale, options)
  return new Intl.DateTimeFormat(choice === 'mdy' ? 'en-US' : choice === 'iso' ? 'sv-SE' : 'en-GB', {
    year: options.year ?? (options.dateStyle ? 'numeric' : undefined),
    month: '2-digit',
    day: '2-digit',
    timeZone: options.timeZone,
  })
}
export function measure(
  value: number | undefined,
  field: 'weight' | 'height' | 'reach',
  formats: Pick<Formats, 'weight' | 'length'>,
  locale: string,
) {
  if (!value) return '—'
  if (field === 'weight')
    return formats.weight === 'kg'
      ? (value * 0.45359237).toLocaleString(locale, { maximumFractionDigits: 1 }) + ' kg'
      : Math.round(value) + ' lb'
  if (formats.length === 'cm') return Math.round(value) + ' cm'
  const inches = Math.round(value / 2.54)
  return field === 'height' ? Math.floor(inches / 12) + '′ ' + (inches % 12) + '″' : inches + '″'
}
