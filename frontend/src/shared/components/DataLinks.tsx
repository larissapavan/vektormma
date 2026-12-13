import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { L } from '../../i18n/lang'

export function correctionLabel(lang: string) {
  return L(lang, 'Sugerir correção', 'Suggest a correction', 'Proposer une correction', 'Sugerir una corrección')
}

const actionClass = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:text-[var(--ink)]'

export function CorrectionLink({ lang, title, path }: { lang: string; title: string; path: string }) {
  const params = new URLSearchParams({ correction: title, page: path })
  return <Link to={`/contact?${params}`} className={actionClass}>{correctionLabel(lang)}</Link>
}

export function SourceLink({ url, lang }: { url?: string | null; lang: string }) {
  if (!url || !/^https?:\/\//i.test(url)) return null
  let host: string
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className={actionClass}>
      <span className="break-all">{L(lang, 'Fonte', 'Source', 'Source', 'Fuente')} · {host}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  )
}
