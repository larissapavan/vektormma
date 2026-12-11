import { useTranslation } from 'react-i18next'

import { L } from '../../../i18n/lang'

/** Identifies the estimate and, when available, the fight's scheduled event. */
export function BoutMode({ event, current = false }: { event: { name: string } | null; current?: boolean }) {
  const { i18n: { language: lang } } = useTranslation()
  const scheduled = L(lang, 'Luta agendada', 'Scheduled fight', 'Combat programmé', 'Pelea programada')
  const title = current
    ? L(lang, 'Simulação atual', 'Current simulation', 'Simulation actuelle', 'Simulación actual')
    : event ? scheduled : L(lang, 'Simulação', 'Simulation', 'Simulation', 'Simulación')
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px]">
      <span className={`border-[1.5px] px-2 py-0.5 text-sm font-bold ${event ? 'border-[var(--ink)] text-[var(--ink)]' : 'border-[var(--muted)] text-[var(--muted)]'}`}>
        {title}
      </span>
      {current ? (
        <span className="text-[var(--muted)]">
          {L(lang, 'Calculada com os dados atuais.', 'Calculated with current data.', 'Calculée à partir des données actuelles.', 'Calculada con los datos actuales.')}
          {event ? <> <span>{scheduled}</span> · <span>{event.name}</span></> : null}
        </span>
      ) : (
        <span className="text-[var(--muted)]">
          {event?.name ?? L(lang, 'Dois atletas escolhidos livremente; a luta não está marcada.', 'Two fighters picked freely; the fight is not booked.', 'Deux combattants choisis librement ; le combat n’est pas programmé.', 'Dos peleadores elegidos libremente; la pelea no está programada.')}
        </span>
      )}
    </p>
  )
}
