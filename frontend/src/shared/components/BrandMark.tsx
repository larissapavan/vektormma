/** The Vektor mark, used by the header and footer. */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="0" y="0" width="32" height="32" rx="7" fill="#141e2b" />
      <path d="M6 8h6l5 14 5-14h5l-8 17h-5z" fill="#a8c8f7" />
    </svg>
  )
}
