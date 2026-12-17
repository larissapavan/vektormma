import { L, localeTag } from '../../i18n/lang'
import { eventDay } from '../../seo/athletes'
import { agendaDayInZone, brasiliaTimeZone } from '../data/agenda'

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

export function CardSchedule({ date, startsAt, lang, showTime = false }: {
  date: string | null
  startsAt?: string | null
  lang: string
  showTime?: boolean
}) {
  const timestamp = startsAt && /(?:Z|[+-]\d\d:\d\d)$/i.test(startsAt) ? new Date(startsAt) : null
  const start = timestamp && Number.isFinite(timestamp.getTime()) ? timestamp : null
  const day = start ? agendaDayInZone(start, brasiliaTimeZone) : date
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      {day ? <time dateTime={day}>{eventDay(day, lang)}</time>
        : <span>{L(lang, 'Data a confirmar', 'Date to be confirmed', 'Date à confirmer', 'Fecha por confirmar')}</span>}
      {showTime ? (
        <>
          <span aria-hidden="true">·</span>
          {start ? <time dateTime={startsAt ?? undefined}>
            {new Intl.DateTimeFormat(localeTag(lang), { timeZone: brasiliaTimeZone, hour: '2-digit', minute: '2-digit' }).format(start)}
            {' '}{L(lang, 'de Brasília', 'Brasília time', 'heure de Brasília', 'hora de Brasilia')}
          </time> : <span>{L(lang, 'Horário a confirmar', 'Time to be confirmed', 'Heure à confirmer', 'Hora por confirmar')}</span>}
        </>
      ) : null}
    </span>
  )
}
