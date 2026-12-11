import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-y border-[var(--rule)]">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-1 py-2 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-5 w-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-5 pb-5">{children}</div>
    </details>
  )
}
