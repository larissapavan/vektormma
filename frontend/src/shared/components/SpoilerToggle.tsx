import { Eye, EyeOff } from 'lucide-react'
import { L } from '../../i18n/lang'
import { setHideSpoilers, useSpoilers } from '../hooks/useSpoilers'

export function SpoilerToggle({ lang }: { lang: string }) {
  const hidden = useSpoilers()
  const Icon = hidden ? EyeOff : Eye
  const label = L(lang, 'Esconder spoilers', 'Hide spoilers', 'Masquer les résultats', 'Ocultar spoilers')
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={hidden}
      onClick={() => setHideSpoilers(!hidden)}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md hover:bg-[var(--panel-hover)] ${hidden ? 'bg-[var(--panel-hover)]' : ''}`}>
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}
