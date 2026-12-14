import { L } from '../../i18n/lang'
import { useFormats, type Formats } from '../data/measurements'
export function FormatSettings({ lang }: { lang: string }) {
  const { current, save } = useFormats()
  const auto = L(lang, 'Padrão', 'Default', 'Par défaut', 'Predeterminado')
  const fields: [keyof Formats, string, string[], string[]][] = [
    ['weight', L(lang, 'Peso', 'Weight', 'Poids', 'Peso'), ['lb', 'kg'], ['lb', 'kg']],
    ['length', L(lang, 'Altura', 'Height', 'Taille', 'Altura'), ['cm', 'ft'], ['cm', 'ft / in']],
    [
      'date',
      L(lang, 'Data', 'Date', 'Date', 'Fecha'),
      ['auto', 'dmy', 'mdy', 'iso'],
      [auto, '31/12/2026', '12/31/2026', '2026-12-31'],
    ],
    ['time', L(lang, 'Hora', 'Time', 'Heure', 'Hora'), ['auto', '12', '24'], [auto, '12 h', '24 h']],
  ]
  return (
    <details className="p-2">
      <summary className="cursor-pointer font-semibold">
        {L(lang, 'Medidas e formatos', 'Units and formats', 'Unités et formats', 'Unidades y formatos')}
      </summary>
      {fields.map(([field, label, values, labels]) => (
        <label key={field} className="flex min-h-11 items-center justify-between gap-1">
          {label}
          <select
            className="max-w-32 rounded border border-[var(--rule)] bg-[var(--panel)] p-1"
            value={current[field]}
            onChange={(e) => save(field, e.target.value)}
          >
            {values.map((v, i) => (
              <option key={v} value={v}>
                {labels[i]}
              </option>
            ))}
          </select>
        </label>
      ))}
    </details>
  )
}
