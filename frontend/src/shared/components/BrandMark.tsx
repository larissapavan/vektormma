/** The narrow masthead uses the first letter of the same signature. */
export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={compact ? 'signature signature-compact' : 'signature'} role="img" aria-label="Vektor MMA">
      <span className="sr-only">Vektor MMA</span>
    </span>
  )
}
