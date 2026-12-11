/** The same mark is used in the header, footer and browser tab. */
export function BrandMark({ className = '' }: { className?: string }) {
  return <img src="/favicon.svg?v=7" width={32} height={32} alt="" className={`shrink-0 ${className}`} />
}
