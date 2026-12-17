import { Check, Link2, Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { L, langPath, uiLang } from '../../i18n/lang'
import { copyText } from '../utils/copyText'

/** Shares or copies a link relative to the site (e.g. "/predictor?a=..."). */
export function CopyLinkButton({ href, label, className = '', nativeShare = false }: {
  href: string
  label?: string
  className?: string
  nativeShare?: boolean
}) {
  const { i18n } = useTranslation()
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const shareOrCopy = async () => {
    const url = new URL(langPath(uiLang(i18n.language), href), window.location.origin).toString()
    if (nativeShare && typeof navigator.share === 'function') {
      try {
        await navigator.share({ url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    const ok = await copyText(url)
    setState(ok ? 'copied' : 'failed')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 2200)
  }

  const idleLabel = label ?? L(i18n.language, 'Copiar link', 'Copy link', 'Copier le lien', 'Copiar enlace')
  const copiedLabel = L(i18n.language, 'Link copiado', 'Link copied', 'Lien copié', 'Enlace copiado')
  const failedLabel = L(i18n.language, 'Falha ao copiar', 'Copy failed', 'Échec de la copie', 'No se pudo copiar')
  const buttonLabel = state === 'copied' ? copiedLabel : state === 'failed' ? failedLabel : idleLabel
  const Icon = state === 'copied' ? Check : nativeShare ? Share2 : Link2

  return (
    <button
      type="button"
      aria-label={buttonLabel}
      onClick={() => void shareOrCopy()}
      className={`ghost-action theme-text inline-flex items-center justify-center gap-1.5 rounded-sm px-4 py-2.5 text-xs font-semibold ${className}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span role="status">{buttonLabel}</span>
    </button>
  )
}
