import { L, localeTag } from '../../i18n/lang'
import { eventDay } from '../../seo/athletes'
import { isTimeZone, scheduleDay, scheduledStart, scheduleTimeZone, venueTime } from '../data/eventTime'
import { useFormats } from '../data/measurements'

const commonZones = ['America/Sao_Paulo', 'America/Manaus', 'America/New_York', 'America/Chicago', 'America/Los_Angeles',
  'America/Mexico_City', 'America/Argentina/Buenos_Aires', 'Europe/Lisbon', 'Europe/London', 'Europe/Paris',
  'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Tokyo', 'Australia/Sydney']

export function EventTimeZoneSelect({ lang, className = '', onChange }: { lang: string; className?: string; onChange?: () => void }) {
  const { current, save } = useFormats()
  const device = Intl.DateTimeFormat().resolvedOptions().timeZone
  const choice = isTimeZone(current.eventTimeZone) ? current.eventTimeZone : venueTime
  const quickZones = [...new Set([device, ...commonZones, 'UTC'].filter(isTimeZone))]
  const allZones = Intl.supportedValuesOf?.('timeZone') ?? []
  const label = L(lang, 'Fuso horário', 'Time zone', 'Fuseau horaire', 'Zona horaria')
  const zoneLabel = (zone: string) => {
    if (zone === 'America/Sao_Paulo') return 'Brasília / São Paulo'
    return zone.split('/').at(-1)?.replaceAll('_', ' ') ?? zone
  }
  const otherZones = [...new Set([...allZones, ...(choice === venueTime ? [] : [choice])])]
    .filter(zone => !quickZones.includes(zone))
    .sort((a, b) => zoneLabel(a).localeCompare(zoneLabel(b), localeTag(lang)))
  return (
    <label className={`inline-grid max-w-full gap-1 text-xs font-semibold ${className}`}>
      {label}
      <select value={choice} onChange={event => { save('eventTimeZone', event.target.value); onChange?.() }}
        className="min-h-11 w-full min-w-0 max-w-64 rounded-md border border-[var(--rule)] bg-[var(--panel)] px-2 text-sm text-[var(--ink)]">
        <option value={venueTime}>{L(lang, 'Local do evento', 'Event venue', 'Lieu de l’événement', 'Sede del evento')}</option>
        {quickZones.map(zone => <option key={zone} value={zone}>{zoneLabel(zone)}{zone === device
          ? ` (${L(lang, 'seu dispositivo', 'your device', 'votre appareil', 'tu dispositivo')})` : ''}</option>)}
        {otherZones.length ? <optgroup label={L(lang, 'Outros fusos', 'Other time zones', 'Autres fuseaux', 'Otras zonas horarias')}>
          {otherZones.map(zone => <option key={zone} value={zone}>{zoneLabel(zone)}</option>)}
        </optgroup> : null}
      </select>
    </label>
  )
}

export function cardStatusLabel(status: 'announced' | 'awaiting' | 'partial' | 'completed', lang: string) {
  switch (status) {
    case 'announced': return L(lang, 'Card anunciado', 'Card announced', 'Carte annoncée', 'Cartelera anunciada')
    case 'awaiting': return L(lang, 'Aguardando confirmação', 'Awaiting confirmation', 'En attente de confirmation', 'Pendiente de confirmación')
    case 'partial': return L(lang, 'Resultados parciais', 'Partial results', 'Résultats partiels', 'Resultados parciales')
    case 'completed': return L(lang, 'Card encerrado', 'Card completed', 'Carte terminée', 'Cartelera finalizada')
  }
}

export function fullCardLabel(lang: string) {
  return L(lang, 'Card completo', 'Full card', 'Carte complète', 'Cartelera completa')
}

export function officialResultsLabel(lang: string) {
  return L(lang, 'Resultados oficiais', 'Official results', 'Résultats officiels', 'Resultados oficiales')
}

export function modelPredictionsLabel(lang: string) {
  return L(lang, 'Previsões do modelo', 'Model predictions', 'Prédictions du modèle', 'Pronósticos del modelo')
}

export function CardSchedule({ date, startsAt, venueZone, lang, showTime = false, showDate = true }: {
  date: string | null
  startsAt?: string | null
  venueZone?: string | null
  lang: string
  showTime?: boolean
  showDate?: boolean
}) {
  const { current } = useFormats()
  const zone = scheduleTimeZone(current.eventTimeZone, venueZone)
  const start = scheduledStart(startsAt)
  const day = scheduleDay(date, startsAt, zone)
  const venue = !isTimeZone(current.eventTimeZone) && isTimeZone(venueZone)
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {showDate && (day ? <time dateTime={day}>{eventDay(day, lang)}</time>
        : <span>{L(lang, 'Data a confirmar', 'Date to be confirmed', 'Date à confirmer', 'Fecha por confirmar')}</span>)}
      {showTime ? (
        <>
          {showDate ? <span aria-hidden="true">·</span> : null}
          {start ? <time dateTime={startsAt ?? undefined}>
            {new Intl.DateTimeFormat(localeTag(lang), {
              timeZone: zone, hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
              hour12: current.time === 'auto' ? undefined : current.time === '12',
            }).format(start)}
            {venue ? ` · ${L(lang, 'hora local', 'local time', 'heure locale', 'hora local')}` : ''}
          </time> : <span>{L(lang, 'Horário a confirmar', 'Time to be confirmed', 'Heure à confirmer', 'Hora por confirmar')}</span>}
        </>
      ) : null}
    </span>
  )
}
